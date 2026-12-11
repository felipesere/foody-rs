require "open3"

# Reads the text out of recipe photos with Tesseract, locally: nothing leaves
# the server. Each photo is straightened (EXIF orientation) and turned grey with
# libvips first, which Tesseract reads more reliably than a raw phone photo.
# RecipeTextParser turns the text into a recipe.
class RecipePhotoReader
  MAX_IMAGES = 5
  MAX_IMAGE_BYTES = 15_000_000
  # Decoded size limit, so a small, highly compressed file can't exhaust memory.
  MAX_PIXELS = 40_000_000
  # What Tesseract gets, as the browser shrinks photos to (recipeFromPhoto.tsx;
  # ones it couldn't decode, HEIC in most browsers, arrive full size): at most
  # this wide, and this many pixels after any enlarging. Width rather than the
  # longest edge, so a long scrolling screenshot keeps its text size.
  MAX_WIDTH = 2400
  MAX_OCR_PIXELS = 16_000_000
  TOO_LARGE = "That photo is too large; try a smaller one."
  # libvips loaders for the formats phones and screenshots produce. Anything
  # else libvips could open (PDF, SVG, ...) is refused. Checked on the file
  # itself: browsers often send HEIC photos with no or a generic type.
  LOADERS = %w[jpegload pngload gifload webpload heifload].freeze
  # Total OCR time for one upload. Kept below Thruster's HTTP_WRITE_TIMEOUT
  # (Dockerfile) and the browser's timeout (recipes.ts), so the user always
  # gets an answer instead of a dropped connection while a recipe is saved.
  TIMEOUT_SECONDS = 120

  # Raised when the photos can't be read; the message is shown to the user.
  class Unreadable < StandardError; end

  # Raised when OCR isn't available on the server.
  class Unavailable < StandardError; end

  # An uploaded photo, read straight from its upload tempfile.
  Image = Data.define(:path)

  # Tesseract language codes joined with "+"; each needs its
  # tesseract-ocr-<code> package installed.
  def self.languages = ENV.fetch("OCR_LANGUAGES", "eng")

  # Returns the text of all photos, in order, separated by blank lines.
  def read(images)
    validate!(images)
    deadline = Process.clock_gettime(Process::CLOCK_MONOTONIC) + TIMEOUT_SECONDS
    text = images.map { |image| ocr(prepare(image), deadline) }.join("\n\n").strip
    raise Unreadable, "Couldn't find any text in that picture." if text.length < 10

    text
  end

  private

  def validate!(images)
    raise Unreadable, "Add a photo of the recipe." if images.empty?
    raise Unreadable, "At most #{MAX_IMAGES} photos per recipe." if images.size > MAX_IMAGES
    raise Unreadable, TOO_LARGE if images.any? { |image| File.size(image.path) > MAX_IMAGE_BYTES }
  end

  # PNG bytes Tesseract can read: upright, greyscale, within MAX_WIDTH and
  # MAX_OCR_PIXELS, and big enough for small print (Tesseract wants roughly
  # 20px+ tall capitals). Uncompressed, as it's only piped into Tesseract.
  def prepare(image)
    require "vips" # needs libvips at runtime; only load it when reading photos
    Vips.block_untrusted(true)
    # Opening only reads the header, so these checks run before decoding.
    picture = Vips::Image.new_from_file(image.path)
    unless LOADERS.include?(picture.get("vips-loader"))
      raise Unreadable, "Photos must be JPEG, PNG, GIF, WebP or HEIC."
    end
    raise Unreadable, TOO_LARGE if picture.width * picture.height > MAX_PIXELS

    # Shrunk while decoding (no limit on height), and turned upright.
    picture = Vips::Image.thumbnail(image.path, MAX_WIDTH, height: 10_000_000, size: :down).colourspace(:b_w)
    scale = (picture.width < 1500) ? [2000.0 / picture.width, 3].min : 1
    scale = [scale, Math.sqrt(MAX_OCR_PIXELS.fdiv(picture.width * picture.height))].min
    picture = picture.resize(scale) if scale != 1
    picture.write_to_buffer(".png", compression: 0)
  rescue Vips::Error => e
    Rails.logger.warn("Couldn't decode uploaded photo: #{e.message}")
    raise Unreadable, "That file doesn't look like a photo Foody can open."
  end

  def ocr(png, deadline)
    stdout, stderr, status = run_tesseract(png, deadline)
    return stdout if status.success?

    Rails.logger.error("tesseract failed: #{stderr}")
    if stderr.include?("Failed loading language")
      raise Unavailable, "Reading photos isn't set up: Tesseract has no data for OCR_LANGUAGES=#{self.class.languages}."
    end
    raise Unreadable, "Couldn't read the text in that picture."
  rescue Errno::ENOENT
    raise Unavailable, "Reading photos isn't set up: the server needs Tesseract (tesseract-ocr) installed."
  end

  # `tesseract stdin stdout`, stopped at the deadline so a pathological image
  # can't hold a Puma thread. The image is written from its own thread, inside
  # the deadline, and a Tesseract that exits early (e.g. a missing language)
  # just leaves the rest unwritten. --psm 3 lets Tesseract find columns itself.
  def run_tesseract(png, deadline)
    command = ["tesseract", "stdin", "stdout", "-l", self.class.languages, "--psm", "3"]
    Open3.popen3(*command) do |stdin, stdout, stderr, wait|
      writer = Thread.new do
        stdin.binmode.write(png)
      rescue Errno::EPIPE
        # Tesseract stopped reading; its exit status and stderr say why.
      ensure
        stdin.close
      end
      out = Thread.new { stdout.read }
      err = Thread.new { stderr.read }

      remaining = deadline - Process.clock_gettime(Process::CLOCK_MONOTONIC)
      unless remaining.positive? && wait.join(remaining)
        begin
          Process.kill("KILL", wait.pid)
        rescue Errno::ESRCH
          # It finished just as time ran out.
        end
        writer.join
        raise Unreadable, "Reading the photos took too long; try fewer or smaller ones."
      end
      writer.join
      [out.value, err.value, wait.value]
    end
  end
end
