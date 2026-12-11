# Turns the OCR'd text of a recipe into its parts (title, servings, time,
# ingredients, method) with plain rules, no AI. It recognises the usual layout: a title, a "Serves 4" line, an "Ingredients"
# list and a "Method" section, and copes when the headings are missing by
# telling ingredient lines (they start with an amount) from method lines (they
# read as sentences).
#
# Returns a Hash: name, servings, duration, website_url, steps, notes and
# ingredients ({name:, value:, unit:, text:}, the shape of a Quantity).
class RecipeTextParser
  # A heading on its own, with at most "(serves 4)" or "for 4" after it; an
  # ingredient after a colon ("Ingredients: 1 onion") is the first one.
  HEADING_END = %q{(?:\s*\([^)]*\)|\s+for\s+\d+[^:]*)?\s*(?::\s*(?<first>.*))?\z}
  # Looked for in order: "You will need" may list equipment above the real
  # "Ingredients".
  INGREDIENTS_HEADINGS = [
    /\Aingredients?#{HEADING_END}/i,
    /\A(?:you will need|you'll need|what you need)#{HEADING_END}/i
  ].freeze
  METHOD_HEADING = /\A(method|directions|instructions|preparation|steps|how to make( it)?|to make)\b[\s:]*\z/i
  OTHER_HEADING = /\A(notes?|tips?|to serve|serving suggestions?|nutrition|storage)\b[\s:]*\z/i
  # Groups within the ingredients ("For the sauce"), not ones.
  SUB_HEADING = /\A(for the|for serving|to serve)\b/i

  # Ways of stating the number of portions that are safe to look for anywhere.
  SERVINGS_STATED = [
    /\b(?:serves|servings|portions?)\b\s*:?\s*(?:about\s+)?(\d+)/i,
    /\b(\d+)\s*(?:-\s*\d+\s*)?(?:servings|portions|people|persons)\b/i
  ].freeze
  # ...plus ones that only mean portions near the title ("Makes 12"), not in
  # a method ("until it makes 2 cups").
  SERVINGS_HEADER = [*SERVINGS_STATED, /\b(?:makes|yields?)\b\s*:?\s*(?:about\s+)?(\d+)/i].freeze
  SERVINGS_LINE = Regexp.union(SERVINGS_HEADER)
  RANGE = /-|–|to/i
  # "1 hour 15 minutes", "45-50 mins".
  DURATION = /\b(\d+(?:\s*#{RANGE}\s*\d+)?\s*(?:hours?|hrs?|minutes?|mins?)\b(?:\s*(?:and\s+)?\d+\s*(?:minutes?|mins?)\b)?)/i
  DURATION_ONLY = /\A#{DURATION}\z/
  TIME_LINE = /\b(time|takes|ready in|prep|cook)\b/i
  URL = %r{\b(?:https?://|www\.)[^\s]+}i

  UNICODE_FRACTIONS = {"½" => "1/2", "⅓" => "1/3", "⅔" => "2/3", "¼" => "1/4", "¾" => "3/4", "⅛" => "1/8"}.freeze

  # Spellings -> Foody's canonical units, on top of the ones Quantity knows.
  # Anything else is kept as text.
  UNITS = Quantity::CANONICAL.values.index_by(&:itself).merge(Quantity::CANONICAL).merge(
    "gr" => "gram", "grams" => "gram", "gramme" => "gram", "grammes" => "gram",
    "kilo" => "kilogram", "kilos" => "kilogram", "kilograms" => "kilogram",
    "millilitres" => "millilitre", "milliliter" => "millilitre", "milliliters" => "millilitre",
    "litres" => "litre", "liter" => "litre", "liters" => "litre",
    "tbs" => "tablespoon", "tablespoons" => "tablespoon", "teaspoons" => "teaspoon"
  ).freeze

  # "200g/7oz", "1 tbsp/15ml", "250ml/9fl oz": the second unit is dropped.
  # The whole imperial part goes, however OCR garbled it ("3/20z" for 3½oz,
  # "1\\b 2oz" for 1lb 2oz): the rest of the slashed word, then any words with
  # a digit or that are imperial units.
  ALTERNATIVE_UNIT = %r{\A([^\s/]+)\s*/\s*\S*(?:\s+(?:\S*\d\S*|fl|oz|lbs?|pints?|pt|cups?)(?=\s|\z))*}i

  # Units kept as written ("2 cloves garlic" -> "2 cloves" of "garlic").
  OTHER_UNITS = %w[
    oz ounce ounces lb lbs pound pounds clove cloves tin tins can cans jar jars pinch pinches
    handful handfuls bunch bunches sprig sprigs slice slices stick sticks sheet sheets packet packets
    pack packs pkt bag bags piece pieces dl cl
  ].freeze

  PACK = /\A(?<size>\d+\s*(?:g|kg|ml|l|oz))\s+(?<pack>#{OTHER_UNITS.join("|")})\b\s*(?<name>.*)\z/i
  AMOUNT = %r{(?:\d+\s+\d+/\d+|\d+/\d+|\d+(?:[.,]\d+)?)(?:\s*#{RANGE}\s*\d+(?:[.,]\d+)?)?}
  INGREDIENT_LINE = /\A(?<amount>#{AMOUNT})\s*(?:x\s+)?(?<rest>.*)\z/i
  # Bullets come through OCR as all sorts of symbols ("•", "*", "°", "¢")...
  BULLET = /\A[^\p{L}\p{N}(]+/
  # ...or as a lone letter before an amount ("e 2 tbsp rice").
  LETTER_BULLET = /\A\p{L}\s+(?=\d)/
  # Words an ingredient line only ends on when it wraps onto the next line
  # ("1 x 400g tin chopped" / "tomatoes"), unlike "2 eggs" / "salt".
  DANGLING = %w[
    and or of with for in
    finely roughly thinly freshly lightly
    chopped diced sliced grated crushed minced dried ground peeled shredded toasted roasted smoked frozen
    fresh large small medium ripe whole plain unsalted salted black white red green brown light dark
    extra virgin caster icing double single olive chicken vegetable beef
  ].freeze
  WRAPS = /(?:[,(]|\b(?:#{DANGLING.join("|")}))\z/i
  # "3 Bean Chilli", "5-Minute Pasta": a title can start with a number too.
  NUMBERED_TITLE = /\A\d+[\s-]+\p{Lu}/
  # "1.", "2)", "Step 3"; not the "1." of an amount like "1.5 litres".
  NUMBERED_STEP = /\A(?:step\s*)?\d{1,2}\s*[.):](?!\d)\s*|\Astep\s*\d{1,2}\s*/i
  SENTENCE_END = /[.!]\z/

  def self.parse(text) = new(text).parse

  def initialize(text)
    @text = normalize(text)
  end

  def parse
    paragraphs = @text.split(/\n\s*\n/).map do |paragraph|
      paragraph.lines.map { |line| line.sub(BULLET, "").strip }.reject(&:empty?)
    end.reject(&:empty?)
    # OCR separates paragraphs with blank lines; unnumbered steps follow them.
    @paragraph_of = {}.compare_by_identity
    paragraphs.each_with_index { |paragraph, i| paragraph.each { |line| @paragraph_of[line] = i } }
    lines = paragraphs.flatten
    # Taken off first, so the rest never mistakes it for an ingredient.
    numbered_title = lines.shift if numbered_title?(lines)

    ingredient_lines, method_lines, intro = sections(lines)
    ingredients = merge_wrapped(ingredient_lines).filter_map { |line| ingredient(line) }
    steps = steps_from(method_lines)

    {
      name: numbered_title || title(intro),
      servings: count(intro, SERVINGS_HEADER) || count(lines, SERVINGS_STATED),
      duration: duration(intro),
      website_url: website(intro),
      steps: steps,
      ingredients: ingredients,
      notes: notes(ingredients, steps)
    }
  end

  private

  def normalize(text)
    text = text.to_s
    # Before NFKC, which would turn "½" into "1⁄2" with a fraction slash.
    UNICODE_FRACTIONS.each { |char, fraction| text = text.gsub(/(\d)#{char}/, "\\1 #{fraction}").gsub(char, fraction) }
    text.unicode_normalize(:nfkc)
      .tr("⁄", "/")
      # OCR reads 1¾ as "13/4": a whole number run into a proper fraction.
      .gsub(%r{\b(\d)(\d)/([2-8])\b}) { ($2.to_i < $3.to_i) ? "#{$1} #{$2}/#{$3}" : $& }
      .delete("\r")
      .gsub(/[‘’]/, "'").gsub(/[“”]/, '"')
      # A hyphen at a line break is kept: "self-" / "raising" is self-raising,
      # and a long word split in a method ("ingre-dients") reads well enough.
      .gsub(/(\w)-\n(\w)/, "\\1-\\2")
      .gsub(/[ \t]+/, " ")
  end

  # [ingredient lines, method lines, intro lines (title, servings, time)]
  def sections(lines)
    ingredients_at, first = ingredients_heading(lines)
    method_at = lines.index { |line| line.match?(METHOD_HEADING) }

    if ingredients_at && method_at
      # Each runs to the other's heading or to the end, whichever OCR read
      # first (two columns with the method on the left come method first).
      ingredients = [*first, *lines[(ingredients_at + 1)...((method_at > ingredients_at) ? method_at : lines.size)]]
      method = lines[(method_at + 1)...((ingredients_at > method_at) ? ingredients_at : lines.size)]
      [until_other_heading(ingredients), until_other_heading(method), lines[0...[ingredients_at, method_at].min]]
    elsif ingredients_at
      rest = [*first, *lines[(ingredients_at + 1)..]]
      split = method_start(rest)
      [until_other_heading(rest[0...split]), until_other_heading(rest[split..]), lines[0...ingredients_at]]
    elsif method_at
      ingredients, intro = lines[0...method_at].partition { |line| ingredient_like?(line) }
      [ingredients, until_other_heading(lines[(method_at + 1)..]), intro]
    else
      intro = lines.take_while { |line| !ingredient_like?(line) }
      body = lines[intro.size..]
      ingredients, candidates = split_unheaded(body)
      # The method is the paragraphs of sentences among the ingredient lines.
      with_sentences = candidates.select { |line| sentence?(line) }.map { |line| @paragraph_of[line] }.to_set
      [ingredients, candidates.select { |line| with_sentences.include?(@paragraph_of[line]) }, intro]
    end
  end

  # [index of the ingredients heading, an ingredient on the same line or nil]
  def ingredients_heading(lines)
    INGREDIENTS_HEADINGS.each do |heading|
      lines.each_with_index do |line, i|
        found = heading.match(line) or next
        first = found[:first].presence
        @paragraph_of[first] = @paragraph_of[line] if first
        return [i, first]
      end
    end
    nil
  end

  # [ingredient lines, other lines] of text without headings. A line that
  # carries on an unfinished sentence ("Boil the potatoes in" / "1.5 litres
  # of water.") belongs with it, even if it starts with an amount.
  def split_unheaded(lines)
    previous = nil
    lines.partition do |line|
      like = ingredient_like?(line)
      continues = previous && !previous.match?(SENTENCE_END) && @paragraph_of[previous] == @paragraph_of[line]
      previous = like ? nil : line
      like && !continues
    end
  end

  # A section up to an unrelated heading such as "Notes" or "Tips".
  def until_other_heading(lines)
    lines.take_while { |line| !line.match?(OTHER_HEADING) }
  end

  # Where the method starts when the ingredients run straight into it: after
  # the last ingredient line before the first sentence or numbered step, so
  # lines without an amount among the ingredients ("Salt and freshly ground
  # black pepper") stay ingredients.
  def method_start(lines)
    first = lines.index { |line| line.match?(NUMBERED_STEP) || (line.match?(SENTENCE_END) && line.split.size >= 4 && !ingredient_like?(line)) }
    return lines.size unless first

    last_ingredient = lines[0...first].rindex { |line| ingredient_like?(line) }
    start = last_ingredient ? last_ingredient + 1 : 0
    # Short phrases right after the list are more ingredients ("Salt and
    # pepper"); a method's first line runs the width of the page.
    start += 1 while start < first && lines[start].split.size <= 5 && !lines[start].match?(SENTENCE_END)
    start
  end

  def ingredient_like?(line)
    line = line.sub(LETTER_BULLET, "")
    line.match?(INGREDIENT_LINE) && !line.match?(NUMBERED_STEP) && line.split.size <= 12 &&
      !line.match?(SERVINGS_LINE) && !line.match?(DURATION_ONLY)
  end

  def sentence?(line) = line.split.size >= 6 || line.match?(SENTENCE_END)

  # A long ingredient can wrap onto a second line that starts without an
  # amount, e.g. "1 x 400g tin chopped" / "tomatoes".
  def merge_wrapped(lines)
    lines.each_with_object([]) do |line, merged|
      if merged.any? && ingredient_like?(merged.last) && merged.last.match?(WRAPS) &&
          !ingredient_like?(line) && line.match?(/\A[\p{Ll}(]/) && line.split.size <= 3
        merged[-1] = "#{merged.last} #{line}"
      else
        merged << line
      end
    end
  end

  def ingredient(line)
    line = line.sub(LETTER_BULLET, "").strip
    return if line.length < 2 || line.match?(SUB_HEADING) || line.end_with?(":")

    match = line.match(INGREDIENT_LINE)
    return {name: clean_name(line), value: nil, unit: "arbitrary", text: "some"} unless match

    amount, rest = match[:amount], match[:rest].sub(ALTERNATIVE_UNIT, '\\1')
    # "1 x 400g tin chopped tomatoes": a count of packs of a given size.
    if (pack = PACK.match(rest))
      text = "#{amount} x #{pack[:size]} #{pack[:pack]}"
      return {name: clean_name(pack[:name]), value: nil, unit: "arbitrary", text: text}
    end

    # "200g" arrives as amount "200" + rest "g flour".
    unit_word, name = rest.split(/\s+/, 2)
    unit = unit_key(unit_word)
    canonical = UNITS[unit]
    if canonical && !amount.match?(RANGE)
      {name: clean_name(name.to_s), value: number(amount), unit: canonical, text: nil}
    elsif known_unit?(unit)
      # A unit Foody doesn't measure in, or a range ("2-3 tbsp"), as written.
      {name: clean_name(name.to_s), value: nil, unit: "arbitrary", text: "#{amount} #{unit_word}"}
    elsif amount.match?(RANGE)
      {name: clean_name(rest), value: nil, unit: "arbitrary", text: amount}
    elsif amount.match?(/\A\d{2,}9\z/)
      # OCR reads "225g" as "2259"; nobody needs 109 or more of something.
      {name: clean_name(rest), value: number(amount.chop), unit: "gram", text: nil}
    else
      name = clean_name(rest)
      # "4 garlic cloves": the unit after the name.
      if (wrapped = name.match(/\A(?<name>.+)\s(?<unit>\S+)\z/)) && OTHER_UNITS.include?(unit_key(wrapped[:unit]))
        {name: wrapped[:name], value: nil, unit: "arbitrary", text: "#{amount} #{wrapped[:unit]}"}
      else
        {name: name, value: number(amount), unit: "count", text: nil}
      end
    end
  end

  # A unit word as UNITS and OTHER_UNITS spell it.
  def unit_key(word) = word.to_s.downcase.delete_suffix(".")

  def known_unit?(unit) = UNITS.key?(unit) || OTHER_UNITS.include?(unit)

  # "3 Bean Chilli" first, on its own line or above the servings, with no
  # unit after the number: a title rather than 3 of "Bean Chilli".
  def numbered_title?(lines)
    first, second = lines
    return false unless first&.match?(NUMBERED_TITLE) && ingredient_like?(first)

    return false if known_unit?(unit_key(first[INGREDIENT_LINE, :rest].split.first))

    second.nil? || @paragraph_of[second] != @paragraph_of[first] ||
      second.match?(SERVINGS_LINE) || second.match?(TIME_LINE)
  end

  # A web address near the title, as a screenshot of a recipe site shows it;
  # not one in a cookbook's footer. Without trailing punctuation.
  def website(intro)
    url = intro.join(" ")[URL]&.sub(/[.,;:!?)\]]+\z/, "") or return
    url.start_with?("http") ? url : "https://#{url}"
  end

  # "large onions, finely chopped (about 300g)" -> "large onions"
  def clean_name(name)
    name
      .sub(/\Aof\s+/i, "")
      .sub(/\s*\(.*?\)\s*/, " ")
      .split(/,|;| - /).first.to_s
      .gsub(/[^\p{L}\p{N}\s'&-]/, "")
      .squish
  end

  # "3", "1.5", "1/2" or "1 1/2" (decimal commas already made points).
  def number(amount)
    whole, fraction = amount.tr(",", ".").split(/\s+/, 2)
    simple_number(whole) + (fraction ? simple_number(fraction) : 0)
  end

  def simple_number(text)
    numerator, denominator = text.split("/").map(&:to_f)
    (denominator.to_f > 0) ? numerator / denominator : numerator.to_f
  end

  # Numbered steps start at their numbers, whatever blank lines OCR put in
  # between; unnumbered ones are a paragraph each.
  def steps_from(lines)
    chunks = if lines.any? { |line| line.match?(NUMBERED_STEP) }
      lines.slice_before { |line| line.match?(NUMBERED_STEP) }
    else
      lines.chunk_while { |a, b| @paragraph_of[a] == @paragraph_of[b] }
    end
    chunks.map { |chunk| chunk.join(" ").sub(NUMBERED_STEP, "").squish }.reject { |step| step.length < 3 }
  end

  # The first intro line that reads like a title: short, mostly letters, and
  # not the servings/time line or a web address.
  def title(intro)
    intro.find do |line|
      line.length.between?(3, 80) &&
        line.scan(/\p{L}/).size >= line.length * 0.6 &&
        !line.match?(SERVINGS_LINE) && !line.match?(URL) && !line.match?(METHOD_HEADING) &&
        !ingredient_like?(line) && line.split.size <= 10
    end&.then { |line| line.squish.sub(/[.:]\z/, "") }
  end

  def count(lines, patterns)
    lines.each do |line|
      patterns.each do |pattern|
        count = line[pattern, 1].to_i
        return count if count.between?(1, 100)
      end
    end
    nil
  end

  # Looked for near the title only: a method is full of times ("cook for 10
  # minutes") that aren't the recipe's.
  def duration(intro)
    line = intro.find { |l| l.match?(TIME_LINE) && l.match?(DURATION) } ||
      intro.find { |l| l.length < 40 && l.match?(DURATION) }
    line && line[DURATION, 1].squish
  end

  def notes(ingredients, steps)
    return "" if ingredients.any? && steps.any?

    missing = [("ingredients" if ingredients.empty?), ("method" if steps.empty?)].compact.join(" or ")
    "Couldn't find the #{missing} in the photo, so here is all the text it read:\n\n#{@text.strip}"
  end
end
