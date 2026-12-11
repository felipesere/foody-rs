require "rails_helper"

RSpec.describe "Api::V1::RecipePhotos", type: :request do
  let(:ocr_text) do
    <<~TEXT
      Garlic Pasta
      Serves 4

      Ingredients
      400g spaghetti
      4 cloves garlic
      2 tbsp butter
      1 tbsp Butter

      Method
      1. Boil the pasta.
      2. Fry the garlic in butter.
    TEXT
  end

  def photo(content_type = "image/jpeg")
    Rack::Test::UploadedFile.new(StringIO.new("fake image bytes"), content_type, original_filename: "recipe.jpg")
  end

  def ocr_reads(text)
    allow_any_instance_of(RecipePhotoReader).to receive(:read) do |_reader, images|
      expect(images.map { |image| File.binread(image.path) }).to eq(["fake image bytes"])
      text
    end
  end

  it "creates a recipe from the photo's text, reusing known ingredients" do
    garlic = create(:ingredient, name: "Garlic")
    ocr_reads(ocr_text)

    post "/api/v1/recipes/from_photos", params: {images: [photo]}

    expect(response).to have_http_status(:created)
    body = response.parsed_body
    expect(body).to include(
      "name" => "Garlic Pasta",
      "servings" => 4,
      "source" => "manual",
      "author" => nil,
      "steps" => ["Boil the pasta.", "Fry the garlic in butter."]
    )
    quantities = body["ingredients"].to_h { |ri| [ri["ingredient"]["name"], ri["quantities"].first] }
    expect(quantities).to eq(
      "spaghetti" => {"unit" => "gram", "value" => 400.0, "text" => nil},
      "Garlic" => {"unit" => "arbitrary", "value" => nil, "text" => "4 cloves"},
      "butter" => {"unit" => "tablespoon", "value" => 3.0, "text" => nil}
    )
    expect(body["ingredients"].find { |ri| ri["ingredient"]["name"] == "Garlic" }["ingredient"]["id"]).to eq(garlic.id)
  end

  it "matches existing ingredients across singular and plural" do
    onions = create(:ingredient, name: "onions")
    ocr_reads("Soup\nIngredients\n1 onion\nMethod\nCook it.")

    post "/api/v1/recipes/from_photos", params: {images: [photo]}

    expect(response.parsed_body["ingredients"].first["ingredient"]["id"]).to eq(onions.id)
  end

  it "folds the same ingredient in singular and plural into one" do
    ocr_reads("Soup\nIngredients\n2 onions\n1 onion, diced\nMethod\nCook it.")

    post "/api/v1/recipes/from_photos", params: {images: [photo]}

    expect(response).to have_http_status(:created)
    ingredients = response.parsed_body["ingredients"]
    expect(ingredients.map { |ri| ri["ingredient"]["name"] }).to eq(["onions"])
    expect(ingredients.first["quantities"].first).to include("unit" => "count", "value" => 3.0)
  end

  it "matches existing ingredients whatever their case" do
    onion = create(:ingredient, name: "Onion")
    ocr_reads("Soup\nIngredients\n1 onion\nMethod\nBoil it all.")

    post "/api/v1/recipes/from_photos", params: {images: [photo]}

    expect(response.parsed_body["ingredients"].first["ingredient"]["id"]).to eq(onion.id)
  end

  it "matches existing ingredients however they're hyphenated or spaced" do
    flour = create(:ingredient, name: "self-raising flour")
    ocr_reads("Cake\nIngredients\n200g self raising flour\nMethod\nBake it.")

    post "/api/v1/recipes/from_photos", params: {images: [photo]}

    expect(response.parsed_body["ingredients"].first["ingredient"]["id"]).to eq(flour.id)
  end

  it "writes an ingredient listed in different units as a sum of both" do
    ocr_reads("Toast\nIngredients\n2 tbsp butter\n1 tsp butter\nMethod\nSpread it.")

    post "/api/v1/recipes/from_photos", params: {images: [photo]}

    expect(response.parsed_body["ingredients"].first["quantities"].first)
      .to include("unit" => "arbitrary", "text" => "2 tbsp + 1 tsp")
  end

  it "reports photos it can't read without creating anything" do
    allow_any_instance_of(RecipePhotoReader).to receive(:read)
      .and_raise(RecipePhotoReader::Unreadable, "Couldn't find any text in that picture.")

    expect {
      post "/api/v1/recipes/from_photos", params: {images: [photo]}
    }.not_to change(Recipe, :count)

    expect(response).to have_http_status(:unprocessable_content)
    expect(response.parsed_body["errors"]).to eq(["Couldn't find any text in that picture."])
  end

  it "reports missing OCR as unavailable" do
    allow_any_instance_of(RecipePhotoReader).to receive(:read)
      .and_raise(RecipePhotoReader::Unavailable, "no tesseract")

    post "/api/v1/recipes/from_photos", params: {images: [photo]}

    expect(response).to have_http_status(:service_unavailable)
  end

  it "asks for a photo when none was sent" do
    post "/api/v1/recipes/from_photos"

    expect(response).to have_http_status(:unprocessable_content)
    expect(response.parsed_body["errors"]).to eq(["Add a photo of the recipe."])
  end
end
