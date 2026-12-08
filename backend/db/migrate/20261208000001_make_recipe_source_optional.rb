# A recipe whose method is stored in Foody itself needn't point anywhere else:
# book/website becomes an optional "adapted from" credit.
class MakeRecipeSourceOptional < ActiveRecord::Migration[8.1]
  def change
    change_column_null :recipes, :source, true
  end
end
