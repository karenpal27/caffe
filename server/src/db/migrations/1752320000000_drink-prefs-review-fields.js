/**
 * Drink preferences from the Figma coffee-prefs screen (strength, temp,
 * syrup, milk, roast) + review visit date and photo. Forward-only, additive.
 */

exports.up = (pgm) => {
  pgm.addColumns("user_preferences", {
    coffee_strength: { type: "integer", check: "coffee_strength BETWEEN 0 AND 4" },
    temp: { type: "text", check: "temp IN ('iced','hot')" },
    syrup: { type: "text", check: "syrup IN ('none','vanilla','caramel','lavender')" },
    milk: { type: "text", check: "milk IN ('regular','almond','soy','oat')" },
    roast: { type: "text", check: "roast IN ('light','medium','medium_dark','dark')" },
  });

  pgm.addColumns("reviews", {
    visited_at: { type: "date" },
    photo_url: { type: "text" },
  });
};

exports.down = false;
