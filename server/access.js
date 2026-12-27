// Decides who may load a design's panel files.
//
// Every free design is open to everyone. Paid designs are locked for now: the gallery
// shows them with a price, but their panels are never sent. When payments are added,
// check the visitor's purchase here and return true if they own the design.
export function canUse(design, _request) {
  return design.price === 0;
}
