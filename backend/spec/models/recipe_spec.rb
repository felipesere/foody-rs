require "rails_helper"

RSpec.describe Recipe, type: :model do
  describe "validations" do
    it "requires a name" do
      recipe = build(:recipe, name: nil)
      expect(recipe).not_to be_valid
      expect(recipe.errors[:name]).to include("can't be blank")
    end

    it "rejects an unknown source" do
      recipe = build(:recipe, source: "magazine")
      expect(recipe).not_to be_valid
      expect(recipe.errors[:source]).to be_present
    end

    it "allows a manual source, with or without an author" do
      expect(build(:recipe, :manual)).to be_valid
      expect(build(:recipe, :manual, author: "Grandma")).to be_valid
    end

    it "drops credit details that don't belong to the source" do
      manual = create(:recipe, source: "manual", book_title: "Joy", book_page: 3, website_url: "https://x.example", author: "Grandma")
      expect(manual).to have_attributes(book_title: nil, book_page: nil, website_url: nil, author: "Grandma")

      book = create(:recipe, source: "book", book_title: "Joy", book_page: 3, website_url: "https://x.example", author: "Grandma")
      expect(book).to have_attributes(book_title: "Joy", book_page: 3, website_url: nil, author: nil)

      website = create(:recipe, :website, book_title: "Joy", book_page: 3)
      expect(website).to have_attributes(book_title: nil, book_page: nil, website_url: "https://example.com/recipe")
    end

    it "requires a source" do
      [nil, ""].each do |source|
        expect(build(:recipe, :manual, source: source)).not_to be_valid
      end
    end

    it "treats a blank author as none" do
      expect(create(:recipe, :manual, author: "  ").author).to be_nil
      expect(create(:recipe, :manual, author: " Grandma ").author).to eq("Grandma")
    end

    context "when source is 'book'" do
      it "requires book_title and book_page" do
        recipe = build(:recipe, source: "book", book_title: nil, book_page: nil)
        expect(recipe).not_to be_valid
        expect(recipe.errors[:book_title]).to be_present
        expect(recipe.errors[:book_page]).to be_present
      end

      it "does not require website_url" do
        recipe = build(:recipe, source: "book", website_url: nil)
        expect(recipe).to be_valid
      end
    end

    context "when source is 'website'" do
      it "requires website_url" do
        recipe = build(:recipe, :website, website_url: nil)
        expect(recipe).not_to be_valid
        expect(recipe.errors[:website_url]).to be_present
      end

      it "does not require book_title or book_page" do
        recipe = build(:recipe, :website)
        expect(recipe).to be_valid
      end
    end
  end

  describe "steps" do
    it "defaults to no steps" do
      expect(create(:recipe).steps).to eq([])
    end

    it "keeps steps in order, stripping whitespace and dropping empty ones" do
      recipe = create(:recipe, steps: ["  Chop the onions. ", "", "   ", "Fry them.\nStir often."])
      expect(recipe.reload.steps).to eq(["Chop the onions.", "Fry them.\nStir often."])
    end

    it "rejects steps that aren't a list of text" do
      [{"1" => "Mix"}, "Mix", [1, 2], [["Mix"]]].each do |steps|
        recipe = build(:recipe, steps: steps)
        expect(recipe).not_to be_valid, "expected #{steps.inspect} to be rejected"
        expect(recipe.errors[:steps]).to include("must be a list of text")
      end
    end
  end

  describe "associations" do
    it "has many ingredients through recipe_ingredients" do
      recipe = create(:recipe)
      apples = create(:ingredient, name: "Apples")
      create(:recipe_ingredient, recipe: recipe, ingredient: apples, unit: "count", value: 3)

      expect(recipe.ingredients).to contain_exactly(apples)
      expect(recipe.recipe_ingredients.first.unit).to eq("count")
    end

    it "destroys recipe_ingredients when the recipe is destroyed" do
      recipe = create(:recipe)
      create(:recipe_ingredient, recipe: recipe)

      expect { recipe.destroy }.to change(RecipeIngredient, :count).by(-1)
    end
  end

  describe ".all_tags" do
    it "returns a deduplicated list across all recipes" do
      create(:recipe, tags: ["quick", "vegan"])
      create(:recipe, tags: ["quick", "dinner"])
      create(:recipe, tags: [])

      expect(Recipe.all_tags).to contain_exactly("quick", "vegan", "dinner")
    end
  end

  describe ".with_full_ingredients" do
    it "eager-loads recipe_ingredients, ingredients and aisles" do
      aisle = create(:aisle, name: "Produce", order: 1)
      apples = create(:ingredient, name: "Apples", aisle: aisle)
      recipe = create(:recipe)
      create(:recipe_ingredient, recipe: recipe, ingredient: apples)

      loaded = Recipe.with_full_ingredients.find(recipe.id)

      expect(loaded.association(:recipe_ingredients)).to be_loaded
      expect(loaded.recipe_ingredients.first.association(:ingredient)).to be_loaded
      expect(loaded.recipe_ingredients.first.ingredient.association(:aisle)).to be_loaded
    end
  end

  describe "#destroy" do
    it "removes mealplan meals that use the recipe" do
      recipe = create(:recipe)
      create(:mealplan_meal, recipe: recipe)

      expect { recipe.destroy! }.to change(MealplanMeal, :count).by(-1)
    end

    it "keeps shopping list quantities but clears their recipe" do
      recipe = create(:recipe)
      quantity = create(:shoppinglist_quantity, recipe: recipe)

      recipe.destroy!

      expect(quantity.reload.recipe_id).to be_nil
    end
  end
end
