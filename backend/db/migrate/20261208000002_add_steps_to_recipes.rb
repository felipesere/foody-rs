# The method itself: an ordered list of instructions, edited as a whole.
class AddStepsToRecipes < ActiveRecord::Migration[8.1]
  def change
    add_column :recipes, :steps, :json, default: [], null: false
  end
end
