# A recipe written into Foody itself (e.g. a handed-down family recipe) gets
# its own "manual" source, optionally crediting the person it came from.
class AddManualSourceToRecipes < ActiveRecord::Migration[8.1]
  def change
    add_column :recipes, :author, :string
    # Every recipe has a source. Databases that briefly allowed none get
    # "manual" for those recipes.
    change_column_null :recipes, :source, false, "manual"
  end
end
