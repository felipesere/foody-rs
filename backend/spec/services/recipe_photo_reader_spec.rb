require "rails_helper"

RSpec.describe RecipePhotoReader do
  def image(bytes)
    file = Tempfile.new(["photo", ".bin"], binmode: true)
    file.write(bytes)
    file.close
    (@files ||= []) << file
    RecipePhotoReader::Image.new(path: file.path)
  end

  def png(picture) = image(picture.write_to_buffer(".png"))

  def text_picture(text) = Vips::Image.text(text, dpi: 300).invert

  before { require "vips" }
  after { @files&.each(&:unlink) }

  it "asks for a photo when there is none" do
    expect { described_class.new.read([]) }.to raise_error(RecipePhotoReader::Unreadable, "Add a photo of the recipe.")
  end

  it "rejects files that aren't images" do
    expect { described_class.new.read([image("not really a photo")]) }.to raise_error(RecipePhotoReader::Unreadable, /doesn't look like a photo/)
  end

  it "rejects images too big to decode safely, before decoding them" do
    huge = Vips::Image.black(8000, 6000)
    expect { described_class.new.read([png(huge)]) }.to raise_error(RecipePhotoReader::Unreadable, /too large/)
  end

  describe "preparing a photo for Tesseract" do
    def prepared(picture)
      Vips::Image.new_from_buffer(described_class.new.send(:prepare, png(picture)), "")
    end

    it "keeps a long screenshot's width, so its text stays legible" do
      result = prepared(Vips::Image.black(1170, 8000).invert)

      expect(result.width).to be >= 1170
      expect(result.width * result.height).to be <= RecipePhotoReader::MAX_OCR_PIXELS * 1.01
    end

    it "enlarges a narrow image no further than MAX_OCR_PIXELS" do
      result = prepared(Vips::Image.black(600, 30_000).invert)

      expect(result.width * result.height).to be <= RecipePhotoReader::MAX_OCR_PIXELS * 1.01
    end

    it "shrinks a wide photo to MAX_WIDTH" do
      expect(prepared(Vips::Image.black(4000, 3000)).width).to eq(RecipePhotoReader::MAX_WIDTH)
    end
  end

  context "with Tesseract", skip: (system("which tesseract > /dev/null 2>&1") ? false : "tesseract isn't installed") do
    it "reads the text in a photo" do
      text = described_class.new.read([png(text_picture("Serves 4\n200g plain flour"))])

      expect(text).to include("Serves 4")
      expect(text).to include("200g plain flour")
    end

    it "reports a missing OCR language as a setup problem" do
      stub_const("ENV", ENV.to_h.merge("OCR_LANGUAGES" => "xyz"))

      expect { described_class.new.read([png(text_picture("Serves 4"))]) }
        .to raise_error(RecipePhotoReader::Unavailable, /OCR_LANGUAGES=xyz/)
    end

    it "gives up at the deadline" do
      stub_const("RecipePhotoReader::TIMEOUT_SECONDS", 0)

      expect { described_class.new.read([png(text_picture("Serves 4"))]) }
        .to raise_error(RecipePhotoReader::Unreadable, /took too long/)
    end
  end
end
