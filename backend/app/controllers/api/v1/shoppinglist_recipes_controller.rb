class Api::V1::ShoppinglistRecipesController < ApplicationController
  def create
    list = Current.group.shoppinglists.find(params[:shoppinglist_id])
    recipe = Current.group.recipes.find(params[:id])

    shown = shown_quantities
    ActiveRecord::Base.transaction do
      recipe.recipe_ingredients.each do |ri|
        item = list.shoppinglist_items
          .find_or_create_by!(ingredient_id: ri.ingredient_id)
        quantity = shown[ri.ingredient_id] || {unit: ri.unit, value: ri.value, text: ri.text}
        item.shoppinglist_quantities.create!(**quantity, recipe_id: recipe.id)
      end
    end

    head :no_content
  end

  def destroy
    list = Current.group.shoppinglists.find(params[:shoppinglist_id])

    ActiveRecord::Base.transaction do
      ShoppinglistQuantity
        .joins(:shoppinglist_item)
        .where(recipe_id: params[:id], shoppinglist_items: {shoppinglist_id: list.id})
        .destroy_all

      list.shoppinglist_items
        .left_joins(:shoppinglist_quantities)
        .where(shoppinglist_quantities: {id: nil})
        .destroy_all
    end

    head :no_content
  end

  private

  # The amounts the recipe page showed (scaled for more or fewer portions),
  # by ingredient: {quantities: [{ingredient_id:, unit:, value:, text:}]}.
  # Ingredients not given get the recipe's own amounts.
  def shown_quantities
    Array(params[:quantities]).each_with_object({}) do |quantity, shown|
      quantity = quantity.permit(:ingredient_id, :unit, :value, :text)
      next if quantity[:unit].blank?

      shown[quantity[:ingredient_id].to_i] = {
        unit: quantity[:unit],
        value: quantity[:value].presence&.to_f,
        text: quantity[:text].presence
      }
    end
  end
end
