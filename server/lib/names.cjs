"use strict";

/** A name as other people may see it. Some older accounts have their email address as their name. */
const shownName = (text) => (text?.includes("@") ? undefined : text);

/** populate() options for a person whose email address the reader must not see. */
const publicly = (path, select) => ({
  path,
  select,
  transform: (user) => user && { _id: user._id, name: shownName(user.name), username: shownName(user.username) },
});

module.exports = { publicly, shownName };
