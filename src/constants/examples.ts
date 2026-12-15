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
