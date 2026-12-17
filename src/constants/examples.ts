// Faded examples shown in empty sections until someone has their own, using photos from the prototype.
// Each is marked "Example" on screen, and none is a real listing, sale or number about the person.

// An example with `photo: null` is an empty image slot, ready for a photo: put it in assets/images/examples
// and swap the null for require("../../assets/images/examples/<file>.jpg").

export const EXAMPLE_LISTINGS = [
  { title: "Bow front top", price: "£40", views: 31, photo: require("../../assets/images/examples/bow-top.jpg") },
  { title: "Orange sequin skirt", price: "£95", views: 12, photo: require("../../assets/images/examples/sequin-skirt.jpg") },
  { title: "Velvet blazer", price: "£65", views: 42, photo: require("../../assets/images/examples/velvet-blazer.jpg") },
  { title: "Satin mini", price: "£45", views: 18, photo: require("../../assets/images/examples/satin-mini.jpg") },
  { title: "Lilac cycling shorts", price: "£25", views: 8, photo: require("../../assets/images/examples/cycling-shorts.jpg") },
  { title: "Cobalt beanie", price: "£16", views: 27, photo: require("../../assets/images/examples/beanie.jpg") },
];

/** The estimate shown, faded, on Sell before I have filmed my wardrobe. */
export const EXAMPLE_WARDROBE_VALUE = "About £1,240";

export const EXAMPLE_WARDROBE = [
  { title: "Check midi dress", details: "Dresses · Cotton", price: "£70", highDemand: true, photo: require("../../assets/images/examples/check-dress.jpg") },
  { title: "Argyle jumper", details: "Knitwear · Wool", price: "£60", highDemand: true, photo: require("../../assets/images/examples/argyle-jumper.jpg") },
  { title: "Buckle clogs", details: "Shoes · Leather", price: "£65", highDemand: true, photo: require("../../assets/images/examples/clogs.jpg") },
  { title: "Smocked jacket", details: "Tops · Cotton", price: "£48", highDemand: false, photo: require("../../assets/images/examples/smocked-jacket.jpg") },
  { title: "Fair Isle vest", details: "Knitwear · Wool", price: "£40", highDemand: false, photo: require("../../assets/images/examples/knit-vest.jpg") },
  { title: "Tweed trousers", details: "Trousers · Wool", price: "£30", highDemand: false, photo: require("../../assets/images/examples/tweed-trousers.jpg") },
];

// The prototype's Pieces filters, shown before I've saved any pieces of my own.
export const EXAMPLE_PIECE_CATEGORIES = ["Knitwear", "Tops", "Trousers", "Shorts and skirts", "Dresses", "Shoes"];
export const EXAMPLE_PIECE_COLOURS = ["#1F2A44", "#5A3A2A", "#EDE6D3", "#7C7A3F", "#9DB8DE", "#6E1F2E", "#E07BA6", "#151413"];

export const EXAMPLE_SALES = [
  { title: "Red puff sleeve top", date: "12 Nov", stage: "Delivered", price: "£38", photo: null },
  { title: "Copper sequin dress", date: "3 Nov", stage: "Delivered", price: "£90", photo: null },
  { title: "Hand knit wrist warmers", date: "28 Oct", stage: "Delivered", price: "£10", photo: null },
  { title: "Bib shorts", date: "19 Nov", stage: "Shipped", price: "£55", photo: null },
  { title: "Feather trim trousers", date: "21 Nov", stage: "To post", price: "£60", photo: null },
];

export const EXAMPLE_IN_DEMAND = [
  { category: "Barbour jackets", change: "+38%", low: "£12", high: "£85", photo: null },
  { category: "Leather car coats", change: "+24%", low: "£15", high: "£90", photo: null },
  { category: "Mohair knits", change: "+31%", low: "£6", high: "£35", photo: null },
  { category: "Sequin tops", change: "+19%", low: "£5", high: "£45", photo: null },
];

export const EXAMPLE_CONVERSATIONS = [
  {
    name: "Leah Morgan",
    preview: "Offered £32",
    time: "2m",
    unread: true,
    avatar: require("../../assets/images/fitting/look-3.jpg"),
    photo: require("../../assets/images/examples/bow-top.jpg"),
  },
  {
    name: "Hattie Blake",
    preview: "You offered £20",
    time: "1h",
    unread: true,
    avatar: require("../../assets/images/fitting/look-2.jpg"),
    photo: require("../../assets/images/examples/knit-vest.jpg"),
  },
  {
    name: "Rosa Bennett",
    preview: "Amazing, thank you!",
    time: "1d",
    unread: false,
    avatar: require("../../assets/images/fitting/look-5.jpg"),
    photo: require("../../assets/images/examples/satin-mini.jpg"),
  },
];

const look = {
  leah: require("../../assets/images/fitting/look-3.jpg"),
  hattie: require("../../assets/images/fitting/look-2.jpg"),
  rosa: require("../../assets/images/fitting/look-5.jpg"),
  jas: require("../../assets/images/fitting/look-4.jpg"),
};

export const EXAMPLE_OFFERS_RECEIVED = [
  { message: "Leah offered £32 on your Bow front top.", time: "5h", photo: require("../../assets/images/examples/bow-top.jpg"), avatar: look.leah },
  { message: "Hattie countered with £22 for the Fair Isle vest.", time: "1d", photo: require("../../assets/images/examples/knit-vest.jpg"), avatar: look.hattie },
];

export const EXAMPLE_NOTIFICATIONS = [
  { message: "Your Satin mini sold for £45. Post it by Friday.", time: "10m", photo: require("../../assets/images/examples/satin-mini.jpg"), avatar: null },
  { message: "Rosa posted your Buckle clogs. Arrives Thursday.", time: "3h", photo: require("../../assets/images/examples/clogs.jpg"), avatar: look.rosa },
  { message: "Price drop on something you saved: Velvet blazer is now £55.", time: "1d", photo: require("../../assets/images/examples/velvet-blazer.jpg"), avatar: null },
  { message: "Hattie posted a new guide: Knitwear gifting guide.", time: "1d", photo: require("../../assets/images/examples/argyle-jumper.jpg"), avatar: look.hattie },
  { message: "6 new pieces that fit your rules in Tom’s wedding.", time: "2d", photo: require("../../assets/images/examples/check-dress.jpg"), avatar: null },
  { message: "Jas Kaur started following you.", time: "3d", photo: look.jas, avatar: null },
];

export const EXAMPLE_BAG = [
  {
    seller: "Hattie Blake",
    avatar: look.hattie,
    pieces: [
      { title: "Cobalt beanie", size: "One size", price: "£16", photo: require("../../assets/images/examples/beanie.jpg") },
      { title: "Fair Isle vest", size: "Size 10", price: "£22", photo: require("../../assets/images/examples/knit-vest.jpg") },
    ],
  },
  {
    seller: "Rosa Bennett",
    avatar: look.rosa,
    pieces: [{ title: "Buckle clogs", size: "Size 5", price: "£24", photo: require("../../assets/images/examples/clogs.jpg") }],
  },
  // Empty image slots, ready for the founder's own photos.
  {
    seller: "Jas Kaur",
    avatar: look.jas,
    pieces: [
      { title: "Striped polo", size: "Size 12", price: "£18", photo: null },
      { title: "Barrel jeans", size: "Size 10", price: "£30", photo: null },
    ],
  },
];

// Faded image slots on the Wardrobe rule cards until a group has its own. One entry per slot the card shows.
export const EXAMPLE_RULE_PHOTOS = {
  Styles: [null, null],
  Fits: [null],
  Materials: [null],
  Patterns: [null],
  Occasions: [null, null, null],
};

// The prototype's example palette on the Colours card.
export const EXAMPLE_SWATCHES = ["#1F2A44", "#4A2F24", "#7C7A3F", "#EDE6D3"];

// The prototype's example palette strip on the Rules overview's big card.
export const EXAMPLE_PALETTE = [...EXAMPLE_SWATCHES, "#9DB8DE", "#6E1F2E"];

export const EXAMPLE_NEVERS = ["Never wear short sleeves", "Never wear yellow"];
