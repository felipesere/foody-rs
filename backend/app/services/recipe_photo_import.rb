# Creates a Recipe in the current group from photos: RecipePhotoReader OCRs
# them, RecipeTextParser splits the text into a recipe, and this stores it,
# reusing the group's ingredients by name and creating any new ones.
class RecipePhotoImport
  # How a combined amount writes each part: "2 tbsp + 1 tsp", "3 + 200 g".
  SYMBOLS = Quantity::CANONICAL.invert.merge("cup" => "cup", "count" => "").freeze

  def initialize(reader: RecipePhotoReader.new)
    @reader = reader
  end

  # Returns the saved Recipe; raises RecipePhotoReader::Unreadable/Unavailable,
  # or ActiveRecord::RecordInvalid if the result can't be stored.
  def create!(images)
    group = Current.group
    data = RecipeTextParser.parse(@reader.read(images))

    Recipe.transaction do
      recipe = group.recipes.new(
        name: data[:name] || "Recipe from a photo",
        # A screenshot showing its web address credits the website; anything
        # else is a manual recipe (a book and page can be added when editing).
        **(data[:website_url] ? {source: "website", website_url: data[:website_url]} : {source: "manual"}),
        servings: data[:servings],
        duration: data[:duration],
        notes: data[:notes],
        steps: data[:steps]
      )
      merged_ingredients(group, data[:ingredients]).each do |ingredient, quantity|
        recipe.recipe_ingredients.new(ingredient: ingredient, **quantity)
      end
      recipe.save!
      recipe
    end
  end

  private

  # A recipe holds each ingredient once, so rows that are the same ingredient
  # ("2 onions" and "1 onion, diced") fold into one quantity. Reuses the
  # group's ingredients by Ingredient.name_key and creates the rest.
  def merged_ingredients(group, rows)
    known = group.ingredients.order(:id).each_with_object({}) do |ingredient, index|
      index[Ingredient.name_key(ingredient.name)] ||= ingredient
    end

    rows.each_with_object({}) do |row, merged|
      next if row[:name].empty?

      ingredient = known[Ingredient.name_key(row[:name])] ||= group.ingredients.create!(name: row[:name])
      quantity = row.except(:name)
      merged[ingredient] = merged.key?(ingredient) ? combine(merged[ingredient], quantity) : quantity
    end
  end

  def combine(first, second)
    if first[:unit] == second[:unit] && first[:unit] != "arbitrary"
      first.merge(value: first[:value] + second[:value])
    else
      {unit: "arbitrary", value: nil, text: [describe(first), describe(second)].join(" + ")}
    end
  end

  def describe(quantity)
    quantity[:text] || "#{quantity[:value].to_s.delete_suffix(".0")} #{SYMBOLS[quantity[:unit]]}".strip
  end
end
