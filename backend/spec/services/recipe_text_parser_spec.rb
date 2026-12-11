require "rails_helper"

RSpec.describe RecipeTextParser do
  def ingredient(parsed, name)
    parsed[:ingredients].find { |i| i[:name] == name } or raise "no #{name.inspect} in #{parsed[:ingredients].map { |i| i[:name] }}"
  end

  context "with a cookbook-style page" do
    let(:parsed) do
      described_class.parse(<<~TEXT)
        CHICKEN AND LEEK PIE

        A comforting pie for cold evenings, with a crisp lid.

        Serves 4    Takes 1 hour 15 minutes

        Ingredients
        • 2 tbsp olive oil
        • 500g chicken thighs, diced
        • 2 large leeks, sliced
        • 1½ tsp dried thyme
        • 1 x 400g tin chopped
        tomatoes
        • 2 cloves garlic, crushed
        • 300 ml chicken stock
        • Salt and pepper

        Method
        1. Heat the oil in a large pan and brown the chicken
        for 5 minutes.
        2. Add the leeks and garlic and cook until soft.

        3. Pour in the stock, season, and simmer for 20 mins.
      TEXT
    end

    it "finds the title, servings and time" do
      expect(parsed).to include(name: "CHICKEN AND LEEK PIE", servings: 4, duration: "1 hour 15 minutes")
    end

    it "reads measured ingredients into Foody's units" do
      expect(ingredient(parsed, "olive oil")).to include(value: 2.0, unit: "tablespoon")
      expect(ingredient(parsed, "chicken thighs")).to include(value: 500.0, unit: "gram")
      expect(ingredient(parsed, "dried thyme")).to include(value: 1.5, unit: "teaspoon")
      expect(ingredient(parsed, "chicken stock")).to include(value: 300.0, unit: "millilitre")
      expect(ingredient(parsed, "large leeks")).to include(value: 2.0, unit: "count")
    end

    it "keeps other amounts as text" do
      expect(ingredient(parsed, "garlic")).to include(unit: "arbitrary", text: "2 cloves")
      expect(ingredient(parsed, "chopped tomatoes")).to include(unit: "arbitrary", text: "1 x 400g tin")
      expect(ingredient(parsed, "Salt and pepper")).to include(unit: "arbitrary", text: "some")
    end

    it "joins numbered steps that wrap over lines" do
      expect(parsed[:steps]).to eq([
        "Heat the oil in a large pan and brown the chicken for 5 minutes.",
        "Add the leeks and garlic and cook until soft.",
        "Pour in the stock, season, and simmer for 20 mins."
      ])
    end

    it "leaves the notes empty when everything was found" do
      expect(parsed[:notes]).to eq("")
    end
  end

  it "splits unnumbered method paragraphs into steps and stops at a notes heading" do
    parsed = described_class.parse(<<~TEXT)
      Pancakes
      Makes 8

      Ingredients:
      100g plain flour
      2 eggs
      300ml milk

      Directions
      Whisk everything into a smooth
      batter and rest for 30 minutes.

      Fry ladlefuls in a hot pan until golden.

      Notes
      Keep warm in a low oven.
    TEXT

    expect(parsed).to include(name: "Pancakes", servings: 8)
    expect(parsed[:ingredients].map { |i| i[:name] }).to eq(["plain flour", "eggs", "milk"])
    expect(parsed[:steps]).to eq([
      "Whisk everything into a smooth batter and rest for 30 minutes.",
      "Fry ladlefuls in a hot pan until golden."
    ])
  end

  it "copes without headings" do
    parsed = described_class.parse(<<~TEXT)
      Tomato soup
      4 servings

      1kg ripe tomatoes
      1 onion
      1/2 tsp sugar

      Roast the tomatoes and onion until soft and slightly charred.
      Blend with the sugar and season to taste before serving.
    TEXT

    expect(parsed).to include(name: "Tomato soup", servings: 4)
    expect(parsed[:ingredients].map { |i| i[:name] }).to eq(["ripe tomatoes", "onion", "sugar"])
    expect(ingredient(parsed, "sugar")).to include(value: 0.5, unit: "teaspoon")
    expect(parsed[:steps].join(" ")).to include("Roast the tomatoes")
  end

  it "copes with OCR misreading bullets as letters and g as 9" do
    parsed = described_class.parse("Cake\nIngredients\ne 2 tbsp rice\n¢ 85g sugar\n* 2259 self-raising flour\n* 4 eggs\nMethod\nBake it.")

    expect(parsed[:ingredients]).to eq([
      {name: "rice", value: 2.0, unit: "tablespoon", text: nil},
      {name: "sugar", value: 85.0, unit: "gram", text: nil},
      {name: "self-raising flour", value: 225.0, unit: "gram", text: nil},
      {name: "eggs", value: 4.0, unit: "count", text: nil}
    ])
  end

  it "keeps amount-less ingredients after the list as ingredients of their own" do
    parsed = described_class.parse("Eggs\nIngredients\n2 eggs\nsalt\nblack pepper\nMethod\nMix it all.")

    expect(parsed[:ingredients].map { |i| i[:name] }).to eq(["eggs", "salt", "black pepper"])
  end

  it "joins an ingredient that wraps after a word it can't end on" do
    parsed = described_class.parse("Stew\nIngredients\n2 large onions, finely\nchopped\n1 tbsp dried\noregano\nMethod\nCook.")

    expect(parsed[:ingredients].map { |i| i[:name] }).to eq(["large onions", "dried oregano"])
  end

  it "takes the first of two units" do
    parsed = described_class.parse("Bake\nIngredients\n200g/7oz plain flour\n1 tbsp / 15ml oil\n250ml/9fl oz milk\nMethod\nMix.")

    expect(parsed[:ingredients]).to eq([
      {name: "plain flour", value: 200.0, unit: "gram", text: nil},
      {name: "oil", value: 1.0, unit: "tablespoon", text: nil},
      {name: "milk", value: 250.0, unit: "millilitre", text: nil}
    ])
  end

  it "ends the ingredients at a Tips section before the method" do
    parsed = described_class.parse("Soup\nIngredients\n1 onion\nTips\nUse a ripe onion.\nMethod\nCook it all.")

    expect(parsed[:ingredients].map { |i| i[:name] }).to eq(["onion"])
    expect(parsed[:steps]).to eq(["Cook it all."])
  end

  it "keeps an ingredient on the heading's line, and prefers Ingredients to You will need" do
    parsed = described_class.parse("Cake\nYou will need: a 20cm tin\nIngredients: 200g flour\n2 eggs\nMethod\nBake.")

    expect(parsed[:ingredients].map { |i| i[:name] }).to eq(["flour", "eggs"])
    expect(parsed[:name]).to eq("Cake")
  end

  it "doesn't take a method line starting with 'ingredients' for the heading" do
    parsed = described_class.parse("Bread\n500g flour\n\nMix the dry\ningredients and knead well.")

    expect(parsed[:ingredients].map { |i| i[:name] }).to eq(["flour"])
  end

  it "reads a title that starts with a number" do
    parsed = described_class.parse("3 Bean Chilli\nServes 4\n\n1 onion\n400g beans\n\nFry the onion, then add the beans.")

    expect(parsed).to include(name: "3 Bean Chilli", servings: 4)
    expect(parsed[:ingredients].map { |i| i[:name] }).to eq(["onion", "beans"])
  end

  it "keeps a hyphen at a line break" do
    parsed = described_class.parse("Cake\nIngredients\n200g self-\nraising flour\nMethod\nBake.")

    expect(parsed[:ingredients].first[:name]).to eq("self-raising flour")
  end

  it "reads a method that OCR found before the ingredients" do
    parsed = described_class.parse("Soup\nMethod\n1. Boil the water.\n2. Add the pasta.\nIngredients\n200g pasta")

    expect(parsed[:steps]).to eq(["Boil the water.", "Add the pasta."])
    expect(parsed[:ingredients].map { |i| i[:name] }).to eq(["pasta"])
    expect(parsed[:name]).to eq("Soup")
  end

  it "ignores a web address in a cookbook's footer" do
    parsed = described_class.parse("Soup\nIngredients\n1 onion\nMethod\nCook it.\nMore recipes at www.example.com.")

    expect(parsed[:website_url]).to be_nil
  end

  it "drops punctuation after a web address" do
    expect(described_class.parse("From www.example.com/soup.\nIngredients\n1 onion\nMethod\nCook.")[:website_url])
      .to eq("https://www.example.com/soup")
  end

  it "reads a BBC Good Food list whose imperial amounts OCR garbled" do
    parsed = described_class.parse(<<~'TEXT')
      Ingredients

      4 garlic cloves, finely chopped
      1 litre/13/4 pints good-quality chicken stock

      100g/3/20z rose harissa

      500g/1\b 2oz orzo, rinsed

      75g/2%/20z Parmesan, grated, plus extra to serve
      30g/1oz fresh flatleaf parsley, finely chopped

      Method

      1. Preheat the oven to 220C/200C Fan/Gas 7.
    TEXT

    expect(parsed[:ingredients]).to eq([
      {name: "garlic", value: nil, unit: "arbitrary", text: "4 cloves"},
      {name: "good-quality chicken stock", value: 1.0, unit: "litre", text: nil},
      {name: "rose harissa", value: 100.0, unit: "gram", text: nil},
      {name: "orzo", value: 500.0, unit: "gram", text: nil},
      {name: "Parmesan", value: 75.0, unit: "gram", text: nil},
      {name: "fresh flatleaf parsley", value: 30.0, unit: "gram", text: nil}
    ])
  end

  it "reads 1¾ written by OCR as 13/4" do
    expect(described_class.parse("Cake\nIngredients\n13/4 cups flour\nMethod\nBake.")[:ingredients].first)
      .to include(value: 1.75, unit: "cup")
  end

  it "picks up a website address from a screenshot, without making it the title" do
    parsed = described_class.parse("www.example.com/recipes/soup\nSoup\nIngredients\n1 onion\nMethod\nCook it all.")
    expect(parsed).to include(website_url: "https://www.example.com/recipes/soup", name: "Soup")
  end

  it "keeps the unit of a range with the amount" do
    parsed = described_class.parse("Ingredients\n2-3 tbsp olive oil\n200-250g flour\n2 - 3 cloves garlic\nMethod\nMix it all.")

    expect(parsed[:ingredients]).to eq([
      {name: "olive oil", value: nil, unit: "arbitrary", text: "2-3 tbsp"},
      {name: "flour", value: nil, unit: "arbitrary", text: "200-250 g"},
      {name: "garlic", value: nil, unit: "arbitrary", text: "2 - 3 cloves"}
    ])
  end

  it "doesn't take a decimal amount for a step number" do
    parsed = described_class.parse(<<~TEXT)
      Mash
      1.5 kg potatoes
      2 tbsp butter

      1. Boil the potatoes in
      1.5 litres of salted water.
      2. Mash with the butter.
    TEXT

    expect(ingredient(parsed, "potatoes")).to include(value: 1.5, unit: "kilogram")
    expect(parsed[:steps]).to eq(["Boil the potatoes in 1.5 litres of salted water.", "Mash with the butter."])
  end

  it "only reads servings and time from the top, not from the method" do
    parsed = described_class.parse(<<~TEXT)
      Sauce
      Ingredients
      200 ml cream
      Method
      Cook the onions for 10 minutes, until it makes 2 cups.
    TEXT

    expect(parsed).to include(name: "Sauce", servings: nil, duration: nil)
  end

  it "still finds servings stated further down" do
    parsed = described_class.parse("Stew\nIngredients\n1 onion\nMethod\nCook it.\nServes 6")
    expect(parsed[:servings]).to eq(6)
  end

  it "has no title rather than an ingredient when the text starts at the ingredients" do
    parsed = described_class.parse("Ingredients\n200g pasta\nSalt and pepper\nMethod\nBoil the pasta.")
    expect(parsed[:name]).to be_nil
  end

  it "keeps long ingredients without an amount in the list when there's no method heading" do
    parsed = described_class.parse(<<~TEXT)
      Beef stew
      Ingredients
      500g beef
      Salt and freshly ground black pepper
      2 carrots
      1 onion
      Brown the beef in a large pan with
      the onion until golden.
      Add the carrots and simmer for an hour.
    TEXT

    expect(parsed[:ingredients].map { |i| i[:name] }).to eq(["beef", "Salt and freshly ground black pepper", "carrots", "onion"])
    expect(parsed[:steps]).to eq([
      "Brown the beef in a large pan with the onion until golden. Add the carrots and simmer for an hour."
    ])
  end

  it "keeps all the text in the notes when it can't find the parts" do
    parsed = described_class.parse("Grandma's biscuits\nmix it all up and bake until done")

    expect(parsed[:notes]).to start_with("Couldn't find the ingredients")
    expect(parsed[:notes]).to include("mix it all up and bake until done")
  end
end
