import { CONTACT_EMAIL } from "@/content/document";

type HelpCentre = {
  title: string;
  intro: string;
  topics: { heading: string; questions: { question: string; answer: string }[] }[];
};

export const HELP: HelpCentre = {
  title: "Help centre",
  intro: "Answers to the questions people ask most. If you can't find what you need, there's a way to reach us at the bottom.",
  topics: [
    {
      heading: "Getting started",
      questions: [
        {
          question: "What is RALE?",
          answer:
            "RALE is one place to post outfits and ideas, understand your style, and buy and sell secondhand clothes in London and across the UK.",
        },
        {
          question: "Why do you need my date of birth?",
          answer: "RALE is for people aged 18 and over, and the law asks us to check. Your date of birth is never shown on your profile.",
        },
      ],
    },
    {
      heading: "Buying",
      questions: [
        {
          question: "How does checkout work?",
          answer:
            "Add pieces to your bag, then check out one seller at a time. Choose a delivery address and speed, and you'll see the items, postage, buyer protection fee and total before you pay by card, Apple Pay or Google Pay.",
        },
        {
          question: "What is the buyer protection fee?",
          answer:
            "It's 5% of the items total plus 70p for each order, and it isn't charged on postage. It covers secure payment, tracked delivery and our help if something goes wrong.",
        },
        {
          question: "How do same day and next day delivery work?",
          answer:
            "Instead of paying straight away, you send the seller a request. Same day is for London, from verified sellers, ordered by 2pm. When the seller accepts, you'll be told and have 1 hour to pay. If they decline or don't answer in time, you're not charged and can choose standard instead.",
        },
        {
          question: "How do offers work?",
          answer:
            "Tap Make an offer on a listing. The seller can accept, decline or counter once, and offers last 48 hours. If your offer is accepted, the piece is held for you at that price for 24 hours.",
        },
        {
          question: "Where's my order?",
          answer:
            "Open Purchases to see each order's progress, from paid to collected, out for delivery and delivered. You'll also get a notification at each step.",
        },
        {
          question: "Something's wrong with my order. What do I do?",
          answer:
            "Open the order and tap Report a problem within 2 days of delivery. Choose what's wrong, describe it and add photos. The seller has 2 days to reply, and if you can't agree, you can ask RALE to decide.",
        },
        {
          question: "Can I return something I changed my mind about?",
          answer:
            "If you bought from a business seller, yes: you have 14 days from delivery and pay the return postage. Pieces from individual sellers can't be returned for a change of mind, but you're still covered if a piece isn't as described.",
        },
      ],
    },
    {
      heading: "Selling",
      questions: [
        {
          question: "How do I list a piece?",
          answer:
            "From the Sell tab, film or photograph your pieces with the guided camera. RALE drafts a listing for each one. Check every detail, add anything marked Add this, then publish.",
        },
        {
          question: "How much does selling cost?",
          answer: "Nothing. You keep the full price of what you sell. Buyers pay the buyer protection fee.",
        },
        {
          question: "How do I send a sold piece?",
          answer:
            "When something sells, you'll be told in your Inbox. Book a CitySprint collection at a time that suits you, or choose to drop it off. For a standard order, do this within 72 hours or the order is cancelled.",
        },
        {
          question: "When do I get paid?",
          answer:
            "Set up payouts from the Sell tab first. Your money is released 2 days after the buyer receives the piece, or when any problem is settled. You can see pending and paid payouts on the Sell tab.",
        },
        {
          question: "Am I an individual or a business seller?",
          answer:
            "If you're clearing out your own wardrobe, you're an individual. If you buy to resell or sell as a company, you're a business, and buyers can return pieces within 14 days for a change of mind.",
        },
        {
          question: "Why am I being asked for tax details?",
          answer:
            "The law requires RALE to tell HMRC about sellers who make 30 or more sales, or about £1,700 or more in sales, in a year. Your details are private to you and RALE.",
        },
      ],
    },
    {
      heading: "Your wardrobe and style",
      questions: [
        {
          question: "What is the Fitting?",
          answer:
            "A short quiz about how you like to dress. RALE uses your answers, and your wardrobe if you film it, to suggest colours, fabrics and style rules. You can retake it from Settings → Your Fitting.",
        },
        {
          question: "Who can see my wardrobe?",
          answer:
            "Only you. Your wardrobe, rules and outfits are private unless you choose to make a piece public or publish your rules on your profile.",
        },
        {
          question: "What does Does this fit my wardrobe? do?",
          answer:
            "On a listing, it compares the piece with your wardrobe and rules and tells you what it would go with. It's a suggestion, so trust your own eye too.",
        },
      ],
    },
    {
      heading: "Posting",
      questions: [
        {
          question: "What can I post?",
          answer: "Photos, videos, audio, articles and guides that link to pieces for sale. Only post what you have the right to share.",
        },
        {
          question: "Why is my post being checked?",
          answer:
            "Posts are checked before they go live to keep RALE safe. Most go live straight away. If one is held, a person on our team will look at it.",
        },
      ],
    },
    {
      heading: "Your account",
      questions: [
        {
          question: "How do I block or report someone?",
          answer:
            "Open their profile and tap Block or Report. You can also report a listing, post, comment or message. You can unblock people from Settings → Blocked accounts.",
        },
        {
          question: "How do I choose which notifications I get?",
          answer:
            "Go to Settings → Notifications. You can switch off social notifications and new pieces for your occasions. Notifications about orders, payments and disputes always arrive.",
        },
        {
          question: "How do I get a copy of my data or delete my account?",
          answer:
            "Go to Settings → Download my data for a copy of everything RALE holds about you. To delete your account, go to Settings → Delete account. You'll need to finish any open orders, disputes and payouts first.",
        },
        {
          question: "I forgot my password.",
          answer: "On the log in screen, tap Forgot password and we'll email you a link to set a new one.",
        },
      ],
    },
    {
      heading: "Still need help?",
      questions: [
        {
          question: "How do I contact RALE?",
          answer: `For a problem with an order, use Report a problem on the order so we have everything we need. For anything else, email us at ${CONTACT_EMAIL}.`,
        },
      ],
    },
  ],
};
