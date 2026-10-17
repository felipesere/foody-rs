namespace :foody do
  desc "Bootstrap the first Group + User: " \
       "bin/rails foody:bootstrap GROUP='Sere Family' EMAIL=felipe@example.com NAME=Felipe"
  task bootstrap: :environment do
    group_name = ENV.fetch("GROUP")
    email = ENV.fetch("EMAIL")
    name = ENV.fetch("NAME")

    group = Group.find_or_create_by!(name: group_name)
    user = User.find_or_create_by!(email: email) do |u|
      u.name = name
      u.group = group
    end

    puts "Bootstrapped group=#{group.name.inspect} user=#{user.email.inspect}"
  end

  desc "Merge ingredients that share the same name (case-insensitive, per group). " \
       "Dry-run by default; pass EXECUTE=true to actually merge: " \
       "bin/rails foody:merge_duplicate_ingredients EXECUTE=true"
  task merge_duplicate_ingredients: :environment do
    execute = ActiveModel::Type::Boolean.new.cast(ENV["EXECUTE"])

    blank_named = Ingredient.where(name: [nil, ""])
    if blank_named.exists?
      puts "Skipping #{blank_named.count} ingredient(s) with a blank name " \
           "(ids: #{blank_named.pluck(:id).join(", ")}) - nothing to match them on, review manually."
    end

    Group.find_each do |group|
      duplicates = group.ingredients.where.not(name: [nil, ""])
        .group_by { |i| i.name.strip.downcase }
        .select { |_, rows| rows.size > 1 }

      next if duplicates.empty?

      puts "Group #{group.name.inspect} (id=#{group.id}):"
      duplicates.each do |name, rows|
        survivor, *extras = rows.sort_by(&:id)
        puts "  #{name.inspect}: keeping ##{survivor.id} (#{survivor.name.inspect}), " \
             "merging #{extras.map { |e| "##{e.id}" }.join(", ")}"

        next unless execute

        acting_user = group.users.first
        unless acting_user
          puts "  Skipping merge - group #{group.name.inspect} has no users to attribute the merge to."
          next
        end

        Current.session = Session.new(user: acting_user)
        begin
          survivor.merge!(extras)
        ensure
          Current.session = nil
        end
      end
    end

    puts execute ? "Done." : "\nDry run only - rerun with EXECUTE=true to actually merge."
  end
end
