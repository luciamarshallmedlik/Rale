import { COMPANY_DETAILS, CONTACT_EMAIL, LAST_UPDATED, type LegalDocument } from "@/content/document";

export const PRIVACY: LegalDocument = {
  title: "Privacy policy",
  updated: LAST_UPDATED,
  intro:
    "This policy explains what personal information RALE collects, why, who we share it with and the choices you have. We never sell your information.",
  sections: [
    {
      heading: "Who we are",
      paragraphs: [
        `RALE is run by ${COMPANY_DETAILS}. We're responsible for your personal information under UK data protection law.`,
        `If you have a question about your information, email us at ${CONTACT_EMAIL}.`,
      ],
    },
    {
      heading: "What we collect",
      paragraphs: [
        "Your account: your email address, password (stored in a scrambled form we can't read), date of birth, name, username, profile photo, bio and style tags.",
        "What you add: listings and their photos, posts, comments, likes, follows, saved posts and what you like about them, offers and messages.",
        "Your wardrobe and style: photos and videos of your clothes, your Fitting answers, the rules you accept, your outfits and your occasions.",
        "Orders and money: what you buy and sell, delivery addresses, order tracking, refunds, returns and disputes. Card details go straight to Stripe and we never see your full card number. If you sell, Stripe collects your identity documents and bank details for payouts.",
        "Tax details: if you reach HMRC's reporting threshold as a seller, your legal name, National Insurance number or Unique Taxpayer Reference, and home address.",
        "How you use RALE: what you view, like, save, skip or buy, so we can show you pieces and posts you're likely to want, and the views on your listings. We also keep technical records, such as when you signed in and errors, to keep RALE working and secure.",
        "Reports: reports you make or that are made about you, and our team's decisions.",
      ],
    },
    {
      heading: "Why we use it",
      paragraphs: [
        "To run your account and the marketplace: taking payments, paying sellers, arranging delivery, handling returns and disputes, and sending you notifications about them. We need to do this to provide RALE to you.",
        "To meet the law: checking you're 18 or over, keeping financial records, and reporting sellers to HMRC when the law requires it.",
        "To keep RALE safe and improve it: checking posts before they go live, reviewing reports, spotting fraud and sellers who may be trading, and choosing what to show you in For you. We do this because it's in our and our users' legitimate interests.",
        "Where we ask for your permission, such as publishing your rules on your profile or sending phone notifications, you can change your mind at any time in Settings.",
      ],
    },
    {
      heading: "AI features",
      paragraphs: [
        "RALE uses AI from Anthropic to draft listings and wardrobe pieces from your photos, suggest style rules, check whether a piece fits your wardrobe and check posts before they go live. To do this we send the relevant photos, text and style details to Anthropic, under terms that don't let them use it to train their models.",
        "AI never makes a final decision about your account. If a post is held by an automated check, a person on our team reviews it, and nothing is added to your wardrobe or rules unless you accept it.",
      ],
    },
    {
      heading: "What other people can see",
      paragraphs: [
        "Anyone using RALE can see your profile, your listings, your posts and comments, and anything you choose to make public, such as wardrobe pieces, outfits or rules. Your wardrobe, Fitting answers, rules, outfits, saved posts, date of birth and email are private unless you choose otherwise.",
        "When you buy, the seller sees your name and the delivery address for that order. When you sell, the buyer sees your username and the order's progress.",
        "People you block can't see your profile, posts or listings.",
      ],
    },
    {
      heading: "Who we share it with",
      paragraphs: [
        "We share information only with companies that help us run RALE, and only what each one needs:",
        "Supabase, which hosts our database, files and sign in. Stripe, for payments, payouts and identity checks. CitySprint, which collects and delivers parcels and needs names and addresses. Mux, which stores and plays videos and audio. Anthropic, for the AI features above. Expo, which delivers phone notifications.",
        "We share information with HMRC when the law requires it, and with the police, courts or regulators if we must by law or to protect someone's safety.",
        "Some of these companies process information outside the UK, including in the United States. When they do, we make sure it's protected by safeguards approved under UK law.",
      ],
    },
    {
      heading: "How long we keep it",
      paragraphs: [
        "We keep your information while you have an account. When you delete your account, we remove your profile, posts, wardrobe, rules, outfits, saved posts and photos, and your login is closed.",
        "Some records have to be kept for longer by law. Orders, payments, refunds, payouts and tax details are kept for 6 years, shown as \"Deleted account\" where your name would appear. Messages about an order stay with that order. Your date of birth is kept only if we have to report you to HMRC.",
      ],
    },
    {
      heading: "Your rights",
      paragraphs: [
        "You can download a copy of your information at any time from Settings → Download my data, and delete your account from Settings → Delete account.",
        "You can also ask us to correct your information, limit how we use it, or stop using it for something you object to, and you can take back any permission you've given. Email us and we'll reply within one month.",
        "If you're unhappy with how we've handled your information, you can complain to the Information Commissioner's Office at ico.org.uk. We'd appreciate the chance to put things right first.",
      ],
    },
    {
      heading: "Keeping it secure",
      paragraphs: [
        "Information is encrypted when it travels between your device and RALE. Access rules mean only you can see your private information, and wardrobe photos are kept in private storage. Only the members of our team who need it can see personal information, and every action they take is recorded.",
      ],
    },
    {
      heading: "Cookies",
      paragraphs: [
        "On the RALE website, we only store what's needed to keep you signed in and remember your settings. We don't use advertising or tracking cookies.",
      ],
    },
    {
      heading: "Changes to this policy",
      paragraphs: [
        "We'll update this policy when what we do with your information changes. If a change matters, we'll tell you in the app.",
      ],
    },
  ],
};
