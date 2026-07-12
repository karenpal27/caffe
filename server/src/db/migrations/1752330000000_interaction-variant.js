/**
 * Records which algorithm variant the user was seeing when they acted —
 * the event log becomes the experiment's measurement source (CTR/save-rate
 * per variant is a query over interactions, not a separate system).
 * Forward-only, additive.
 */

exports.up = (pgm) => {
  pgm.addColumns("interactions", {
    variant: { type: "text" },
  });
};

exports.down = false;
