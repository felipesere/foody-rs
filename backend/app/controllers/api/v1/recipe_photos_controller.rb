# "Add from photo": reads a recipe out of uploaded photos and stores it.
class Api::V1::RecipePhotosController < ApplicationController
  def create
    recipe = RecipePhotoImport.new.create!(uploaded_images)
    recipe = Current.group.recipes.with_full_ingredients.find(recipe.id)
    render json: RecipeSerializer.new(recipe).as_json, status: :created
  rescue RecipePhotoReader::Unreadable, ActiveRecord::RecordInvalid => e
    render json: {errors: [e.message]}, status: :unprocessable_content
  rescue RecipePhotoReader::Unavailable => e
    render json: {errors: [e.message]}, status: :service_unavailable
  end

  private

  def uploaded_images
    Array(params[:images]).grep(ActionDispatch::Http::UploadedFile).map do |file|
      RecipePhotoReader::Image.new(path: file.tempfile.path)
    end
  end
end
