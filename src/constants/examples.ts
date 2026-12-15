// Faded examples shown in empty sections until someone has their own, using photos from the prototype.
// Each is marked "Example" on screen, and none is a real listing, sale or number about the person.

export const EXAMPLE_LISTINGS = [
  { title: "Bow front top", price: "£40", photo: require("../../assets/images/examples/bow-top.jpg") },
  { title: "Orange sequin skirt", price: "£95", photo: require("../../assets/images/examples/sequin-skirt.jpg") },
  { title: "Velvet blazer", price: "£65", photo: require("../../assets/images/examples/velvet-blazer.jpg") },
  { title: "Satin mini", price: "£45", photo: require("../../assets/images/examples/satin-mini.jpg") },
  { title: "Lilac cycling shorts", price: "£25", photo: require("../../assets/images/examples/cycling-shorts.jpg") },
  { title: "Cobalt beanie", price: "£16", photo: require("../../assets/images/examples/beanie.jpg") },
];

export const EXAMPLE_WARDROBE = [
  { title: "Check midi dress", details: "Dresses · Cotton", photo: require("../../assets/images/examples/check-dress.jpg") },
  { title: "Argyle jumper", details: "Knitwear · Wool", photo: require("../../assets/images/examples/argyle-jumper.jpg") },
  { title: "Buckle clogs", details: "Shoes · Leather", photo: require("../../assets/images/examples/clogs.jpg") },
  { title: "Smocked jacket", details: "Tops · Cotton", photo: require("../../assets/images/examples/smocked-jacket.jpg") },
  { title: "Fair Isle vest", details: "Knitwear · Wool", photo: require("../../assets/images/examples/knit-vest.jpg") },
  { title: "Tweed trousers", details: "Trousers · Wool", photo: require("../../assets/images/examples/tweed-trousers.jpg") },
];

export const EXAMPLE_SALES = [
  { title: "Velvet blazer", date: "21 Nov", stage: "To post", price: "£65", photo: require("../../assets/images/examples/velvet-blazer.jpg") },
  { title: "Bow front top", date: "12 Nov", stage: "Shipped", price: "£40", photo: require("../../assets/images/examples/bow-top.jpg") },
  { title: "Satin mini", date: "3 Nov", stage: "Delivered", price: "£45", photo: require("../../assets/images/examples/satin-mini.jpg") },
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
];
