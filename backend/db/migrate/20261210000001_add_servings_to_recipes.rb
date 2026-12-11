# How many portions the recipe makes as written; quantities are scaled from it.
# Unknown (nil) for recipes nobody has counted yet.
class AddServingsToRecipes < ActiveRecord::Migration[8.1]
  def change
    add_column :recipes, :servings, :integer
  end
end
