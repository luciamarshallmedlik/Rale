import { COMPANY_DETAILS, CONTACT_EMAIL, LAST_UPDATED, type LegalDocument } from "@/content/document";

export const TERMS: LegalDocument = {
  title: "Terms",
  updated: LAST_UPDATED,
  intro:
    "These terms are the agreement between you and RALE when you use the RALE app or website. Please read them, along with our Privacy policy. By creating an account you agree to them.",
  sections: [
    {
      heading: "About RALE",
      paragraphs: [
        `RALE is run by ${COMPANY_DETAILS}. In these terms, "RALE", "we" and "us" mean that company, and "you" means the person using RALE.`,
        "RALE is a place to post, understand your style, and buy and sell secondhand clothes and accessories. When you buy a piece, you buy it from the seller, not from RALE. We run the marketplace, take payments, arrange delivery and help when something goes wrong.",
      ],
    },
    {
      heading: "Who can use RALE",
      paragraphs: [
        "You must be 18 or over. You can have one account, and the details you give us must be true.",
        "Keep your password to yourself. You're responsible for what happens on your account, so tell us straight away if you think someone else has used it.",
      ],
    },
    {
      heading: "Your account",
      paragraphs: [
        "You can delete your account at any time from Settings, once any open orders, disputes and payouts have finished.",
        "We can warn you, hide your content or listings, suspend your account or close it if you break these terms, break the law, or put other people at risk. We'll tell you why, unless the law or someone's safety stops us.",
      ],
    },
    {
      heading: "Buying",
      paragraphs: [
        "Before you pay, checkout shows the price of each piece, postage, the buyer protection fee and the total. Prices are set by sellers and every amount is worked out by RALE, never by the app on your phone.",
        "You can check out with one seller at a time, and pieces from the same seller share one postage charge. Payments are handled by Stripe. You can pay by card, Apple Pay or Google Pay.",
        "Always pay through RALE. If you pay a seller any other way, you aren't covered by buyer protection and we can't help if something goes wrong.",
      ],
    },
    {
      heading: "Buyer protection fee",
      paragraphs: [
        "Each order has a buyer protection fee of 5% of the items total plus 70p, rounded to the nearest penny. It isn't charged on postage. It pays for secure payments, delivery tracking and our help with problems.",
        "If an order is cancelled before it's sent, you get the fee back with everything else. If a piece is returned after a dispute, the fee isn't refunded.",
        "Sellers pay no commission and keep the full price of what they sell.",
      ],
    },
    {
      heading: "Delivery",
      paragraphs: [
        "Every order is delivered by CitySprint, within the UK only. Sellers choose which speeds they offer: standard and next day across the UK, and same day within London from verified sellers, ordered by 2pm.",
        "For a standard order, the seller has 72 hours to confirm it by booking a collection or choosing to drop it off. If they don't, the order is cancelled and you get a full refund.",
        "For same day or next day, you send the seller a request instead of paying straight away. They have 2 working hours for same day, or 5 working hours for next day, to accept. Working hours are 8am to 8pm, London time. Once they accept, you have 1 hour to pay. If they decline or don't answer, nothing is charged and you can check out with standard instead.",
        "You can follow your order in Purchases. If a delivery fails, we'll tell you both and help sort it out.",
      ],
    },
    {
      heading: "Offers",
      paragraphs: [
        "You can offer a lower price on any piece for sale. The seller can accept, decline or counter once. Offers and counters last 48 hours.",
        "When an offer is accepted, the piece is held for you at that price for 24 hours. After that, the hold ends.",
      ],
    },
    {
      heading: "Selling",
      paragraphs: [
        "You can only sell pieces you own and have the right to sell. Your listing must describe the piece honestly, including its condition and any damage, and the photos must be of the piece itself.",
        "RALE can draft listings from your photos with AI. Drafts can be wrong, so check every detail before you publish. You're responsible for what your listing says.",
        "You can't sell counterfeit or stolen goods, anything illegal, or pieces from brands on our banned list. We hide listings that break these rules.",
        "To be paid, you set up payouts with Stripe, which checks your identity and bank account. Your payout for an order is released 2 days after delivery, or when any dispute is settled, whichever is later.",
        "Once an order arrives, accept or decline requests and send pieces on time. Missed deadlines are recorded on your account and can lead to action on it.",
      ],
    },
    {
      heading: "Individual and business sellers",
      paragraphs: [
        "When you start selling, you tell us whether you're selling as an individual or as a business. Business sellers are labelled \"Business\" on their listings and must give buyers their legal right to cancel.",
        "If you regularly buy to resell, or sell in large numbers, you're likely to be a business seller. We may ask you to confirm your status, and we can change it if the evidence shows you're trading.",
        "The law requires us to report sellers to HMRC once they make 30 or more sales, or about £1,700 or more in sales, in a calendar year. When you reach that point, we'll ask for your tax details. You can't be paid until you give them.",
      ],
    },
    {
      heading: "Returns from business sellers",
      paragraphs: [
        "If you buy from a business seller, you can return a piece within 14 days of delivery without giving a reason. You pay the return postage.",
        "The seller must refund the price of the piece and the original standard postage within 14 days of receiving it back. Some pieces, such as pierced earrings with a broken hygiene seal, can't be returned for a change of mind. These are marked on the listing.",
        "Pieces bought from individual sellers can't be returned for a change of mind, but you're still protected if a piece isn't as described.",
      ],
    },
    {
      heading: "Problems with an order",
      paragraphs: [
        "If a piece doesn't arrive, or isn't as described, report a problem from the order within 2 days of delivery. Say what's wrong and add photos, unless it didn't arrive. The seller's payout is held while the problem is open.",
        "The seller has 2 days to accept a return, offer a partial refund or reply with their side. If they don't reply in time, you can return the piece for a full refund.",
        "If you and the seller don't agree, either of you can ask RALE to decide. A person on our team will look at what you both sent and decide within 3 working days. The decision can be a full refund, a partial refund, a return, or no refund, and we'll tell you both why.",
        "When a piece is returned after a problem, you book the return courier in the app within 10 days. Once it's back with the seller, you get the price of the piece and the original postage back. The seller isn't paid for the piece and pays the original postage.",
        "Nothing in these terms takes away your legal rights.",
      ],
    },
    {
      heading: "Posts and what you share",
      paragraphs: [
        "You keep ownership of the photos, videos, audio and words you post. You give RALE permission to store, show and share them within RALE, and to use them to promote RALE with credit to you, for as long as they're on RALE.",
        "Only post what you have the right to share. Don't post anything illegal, hateful, harassing, sexual, violent or misleading, or that copies someone else's work or shows someone who hasn't agreed.",
        "Posts may be checked before they go live. Anyone can report a post, comment, message, listing or account, and our team can hide or remove content that breaks these terms.",
      ],
    },
    {
      heading: "Your wardrobe, the Fitting and AI suggestions",
      paragraphs: [
        "Your wardrobe, Fitting answers, rules and outfits are private unless you choose to make them public.",
        "RALE uses AI to suggest style rules, describe wardrobe pieces and say whether a piece fits your wardrobe. These are suggestions, not advice, and they can be wrong. Nothing is added to your wardrobe or rules unless you accept it.",
      ],
    },
    {
      heading: "Messages",
      paragraphs: [
        "Messages are for questions about a listing or an order. Keep them friendly and don't use them to arrange a sale or payment outside RALE.",
        "Our team can read a conversation when it's part of a report or a dispute.",
      ],
    },
    {
      heading: "Things you must not do",
      paragraphs: [
        "Don't misuse RALE. That includes creating fake accounts or reviews, pretending to be someone else, collecting other people's details, sending spam, getting round blocks or bans, interfering with how RALE works, or copying RALE's content or design.",
      ],
    },
    {
      heading: "Our responsibility to you",
      paragraphs: [
        "We work hard to keep RALE running and safe, but we can't promise it will always be available or free of mistakes. We aren't responsible for the pieces sellers list or for what users post.",
        "We're responsible for loss that's a foreseeable result of us breaking these terms or not taking reasonable care. We aren't responsible for loss that wasn't foreseeable, or for business losses.",
        "Nothing in these terms limits our responsibility for death or personal injury caused by our negligence, for fraud, or for anything else the law doesn't allow us to limit.",
      ],
    },
    {
      heading: "Changes to these terms",
      paragraphs: [
        "We may update these terms, for example when we add features or the law changes. If a change matters, we'll tell you in the app before it applies. If you don't agree, you can delete your account.",
      ],
    },
    {
      heading: "Law and contact",
      paragraphs: [
        "These terms are governed by the law of England and Wales. If you live in Scotland or Northern Ireland, you can also bring a claim in your local courts.",
        `If you have a question or a complaint, email us at ${CONTACT_EMAIL}.`,
      ],
    },
  ],
};
