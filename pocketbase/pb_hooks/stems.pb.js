/// <reference path="../pb_data/types.d.ts" />

// Backing tracks keep the paths they had in Supabase's "stems" bucket, e.g.
// text-1789045942261/1789048333871-instrumental.mp3. A track's address is
// /stems/<that path>, which sends the player on to the file itself, so the
// app can name an address before the upload has even finished.
routerAdd("GET", "/stems/{path...}", (e) => {
  const path = e.request.pathValue("path");
  let record;
  try {
    record = e.app.findFirstRecordByData("stem_files", "path", path);
  } catch (_) {
    return e.notFoundError("No such track", null);
  }
  const file = record.getString("file");
  return e.redirect(302, "/api/files/" + record.collection().id + "/" + record.id + "/" + encodeURIComponent(file));
});
