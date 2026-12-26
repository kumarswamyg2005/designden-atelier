"use strict";
// What people may send as a picture, a file or a colour. Others open these, so nothing may point outside this server.

const EMBEDDED = /^data:(image\/(?:png|jpeg|webp|gif)|application\/pdf);base64,[A-Za-z0-9+/]+={0,2}$/;
const OWN_FILE = /^\/(images|uploads)\/(?!.*\.\.)[\w\-./ ()]+$/;

/** The MIME type of an embedded picture or PDF, or undefined. */
const embeddedType = (url) => EMBEDDED.exec(url)?.[1];
const isOwnFile = (url) => OWN_FILE.test(url);

// Model rules. Mongoose turns a refusal into a ValidationError, which is answered with 400.
const pictureField = {
  type: String,
  validate: (url) => !url || isOwnFile(url) || Boolean(embeddedType(url)?.startsWith("image/")),
};
const colorField = { type: String, validate: (color) => !color || /^#[0-9a-f]{6}$/i.test(color) };

module.exports = { embeddedType, isOwnFile, pictureField, colorField };
