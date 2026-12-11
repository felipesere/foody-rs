class Recipe < ApplicationRecord
  include GroupScoped
  include UserAttributed

  SOURCES = %w[book website manual].freeze

  has_many :recipe_ingredients, dependent: :destroy
  has_many :ingredients, through: :recipe_ingredients
  has_many :mealplan_meals, dependent: :destroy
  has_many :shoppinglist_quantities, dependent: :nullify

  validates :name, presence: true
  # "manual" is a recipe written into Foody itself, optionally crediting the
  # person it came from (author).
  normalizes :author, with: ->(author) { author.strip.presence }
  before_validation :clear_fields_the_source_does_not_use
  validates :source, inclusion: {in: SOURCES}
  validates :book_title, :book_page, presence: true, if: -> { source == "book" }
  validates :website_url, presence: true, if: -> { source == "website" }
  validates :servings, numericality: {only_integer: true, greater_than: 0}, allow_nil: true

  # Steps are plain text; surrounding whitespace and empty steps carry no
  # meaning, so they never get stored. Anything else (e.g. from a hand-edited
  # import) is rejected rather than coerced into text.
  before_validation :tidy_steps
  validate :steps_are_text

  scope :with_full_ingredients,
    -> { includes(recipe_ingredients: {ingredient: :aisle}) }

  def self.all_tags
    pluck(:tags).flatten.uniq
  end

  private

  # Stale credit details (e.g. a book title after switching to manual) would
  # otherwise be serialized alongside the new source.
  def clear_fields_the_source_does_not_use
    self.book_title = self.book_page = nil unless source == "book"
    self.website_url = nil unless source == "website"
    self.author = nil unless source == "manual"
  end

  def steps_text?
    steps.is_a?(Array) && steps.all?(String)
  end

  def tidy_steps
    self.steps = steps.map(&:strip).reject(&:empty?) if steps_text?
  end

  def steps_are_text
    errors.add(:steps, "must be a list of text") unless steps_text?
  end
end
