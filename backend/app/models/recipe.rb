class Recipe < ApplicationRecord
  include GroupScoped
  include UserAttributed

  SOURCES = %w[book website].freeze

  has_many :recipe_ingredients, dependent: :destroy
  has_many :ingredients, through: :recipe_ingredients

  # Steps are kept as plain strings; surrounding whitespace and empty steps
  # carry no meaning, so they never get stored.
  normalizes :steps, with: ->(steps) { Array(steps).map { |step| step.to_s.strip }.reject(&:empty?) }

  validates :name, presence: true
  # nil means the recipe stands on its own; book/website is an optional credit.
  normalizes :source, with: ->(source) { source.presence }
  validates :source, inclusion: {in: SOURCES}, allow_nil: true
  validates :book_title, :book_page, presence: true, if: -> { source == "book" }
  validates :website_url, presence: true, if: -> { source == "website" }

  scope :with_full_ingredients,
    -> { includes(recipe_ingredients: {ingredient: :aisle}) }

  def self.all_tags
    pluck(:tags).flatten.uniq
  end
end
