import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { AdminPage, adminStyles } from "@/components/admin-page";
import { Button } from "@/components/button";
import { FormError } from "@/components/form-error";
import { TextField } from "@/components/text-field";
import { colors, radius } from "@/constants/theme";
import {
  type Campaign,
  campaignImageUrl,
  deleteCampaign,
  getAllCampaigns,
  postIdsIn,
  saveCampaign,
  uploadCampaignImage,
} from "@/lib/campaigns";
import { type ListingSummary, NO_FILTERS, searchShop } from "@/lib/listings";
import { useSession } from "@/lib/session";

type Draft = {
  id: string | null;
  title: string;
  imagePath: string | null;
  startDate: string;
  endDate: string;
  listings: { id: string; title: string }[];
  postLinks: string;
};

const EMPTY: Draft = { id: null, title: "", imagePath: null, startDate: "", endDate: "", listings: [], postLinks: "" };
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** P8: Admins pin campaigns to the top of Home and Inspiration, from a start date to an end date. */
export default function CampaignsScreen() {
  const userId = useSession().session?.user.id;
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [version, setVersion] = useState(0);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [search, setSearch] = useState("");
  const [results, setResults] = useState<ListingSummary[]>([]);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    getAllCampaigns().then((result) => {
      if (current) {
        setError(result.ok ? null : result.message);
        setCampaigns(result.ok ? result.value : []);
      }
    });
    return () => {
      current = false;
    };
  }, [version]);

  useEffect(() => {
    if (!search.trim()) {
      return;
    }
    let current = true;
    searchShop({ ...NO_FILTERS, query: search }).then((result) => {
      if (current) {
        setResults(result.ok ? result.value.slice(0, 12) : []);
      }
    });
    return () => {
      current = false;
    };
  }, [search]);

  async function pickImage() {
    if (!userId) {
      return;
    }
    const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"] });
    if (picked.canceled) {
      return;
    }
    const uploaded = await uploadCampaignImage(userId, picked.assets[0].uri);
    if (!uploaded.ok) {
      return setError(uploaded.message);
    }
    setDraft({ ...draft, imagePath: uploaded.value });
  }

  function edit(campaign: Campaign) {
    setDraft({
      id: campaign.id,
      title: campaign.title,
      imagePath: campaign.image_path,
      startDate: londonDate(new Date(campaign.starts_at)),
      endDate: londonDate(new Date(new Date(campaign.ends_at).getTime() - 1)),
      listings: campaign.items.flatMap((item) => (item.type === "listing" ? [{ id: item.listing.id, title: item.listing.title }] : [])),
      postLinks: campaign.items.flatMap((item) => (item.type === "post" ? [item.post.id] : [])).join("\n"),
    });
  }

  function toggleListing(listing: ListingSummary) {
    const linked = draft.listings.some((item) => item.id === listing.id);
    setDraft({
      ...draft,
      listings: linked ? draft.listings.filter((item) => item.id !== listing.id) : [...draft.listings, { id: listing.id, title: listing.title }],
    });
  }

  async function save() {
    if (!draft.imagePath) {
      return setError("Add an image.");
    }
    if (!DATE.test(draft.startDate) || !DATE.test(draft.endDate)) {
      return setError("Write the dates as year, month, day, like 2027-03-01.");
    }
    if (!reason.trim()) {
      return setError("Write a reason. It goes in the audit log.");
    }
    setBusy(true);
    const result = await saveCampaign(
      draft.id,
      {
        title: draft.title,
        imagePath: draft.imagePath,
        startsAt: londonMidnight(draft.startDate),
        endsAt: londonMidnight(dayAfter(draft.endDate)),
        listingIds: draft.listings.map((item) => item.id),
        postIds: postIdsIn(draft.postLinks),
      },
      reason,
    );
    setBusy(false);
    if (!result.ok) {
      return setError(result.message);
    }
    setDraft(EMPTY);
    setReason("");
    setError(null);
    setVersion((previous) => previous + 1);
  }

  async function remove(campaign: Campaign) {
    if (!reason.trim()) {
      return setError(`Write why you're deleting ${campaign.title} first.`);
    }
    const result = await deleteCampaign(campaign.id, reason);
    if (!result.ok) {
      return setError(result.message);
    }
    setReason("");
    setVersion((previous) => previous + 1);
  }

  return (
    <AdminPage title="Campaigns">
      {campaigns.map((campaign) => (
        <View key={campaign.id} style={adminStyles.row}>
          <Text style={adminStyles.cell}>{campaign.title}</Text>
          <Text style={adminStyles.cell}>
            {londonDate(new Date(campaign.starts_at))} to {londonDate(new Date(new Date(campaign.ends_at).getTime() - 1))}, {campaignState(campaign)}, {campaign.items.length} linked
          </Text>
          <Button label={`Edit ${campaign.title}`} variant="secondary" onPress={() => edit(campaign)} />
          <Button label={`Delete ${campaign.title}`} variant="secondary" onPress={() => remove(campaign)} />
        </View>
      ))}

      <Text style={adminStyles.heading}>{draft.id ? `Edit ${draft.title}` : "New campaign"}</Text>
      <View style={adminStyles.form}>
        <TextField label="Title" value={draft.title} onChangeText={(title) => setDraft({ ...draft, title })} maxLength={60} />
        <TextField label="Start date, like 2027-03-01" value={draft.startDate} onChangeText={(startDate) => setDraft({ ...draft, startDate })} />
        <TextField label="Last day, like 2027-03-31" value={draft.endDate} onChangeText={(endDate) => setDraft({ ...draft, endDate })} />
        {draft.imagePath ? (
          <Image
            source={campaignImageUrl(draft.imagePath)}
            accessibilityLabel="Campaign image"
            style={{ width: 240, aspectRatio: 16 / 9, borderRadius: radius.photo, backgroundColor: colors.placeholder }}
            contentFit="cover"
          />
        ) : null}
        <Button label={draft.imagePath ? "Change image" : "Add image"} variant="secondary" onPress={pickImage} />

        <TextField label="Find pieces to link" value={search} onChangeText={setSearch} />
        <View style={adminStyles.choices}>
          {(search.trim() ? results : []).map((listing) => (
            <Pressable
              key={listing.id}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: draft.listings.some((item) => item.id === listing.id) }}
              onPress={() => toggleListing(listing)}
            >
              <Text style={adminStyles.cell}>
                {draft.listings.some((item) => item.id === listing.id) ? "✓ " : ""}
                {listing.title}
              </Text>
            </Pressable>
          ))}
        </View>
        {draft.listings.length > 0 ? <Text style={adminStyles.muted}>Linked: {draft.listings.map((item) => item.title).join(", ")}</Text> : null}
        <TextField
          label="Links to posts, one per line"
          value={draft.postLinks}
          onChangeText={(postLinks) => setDraft({ ...draft, postLinks })}
          multiline
          autoCapitalize="none"
        />
        <TextField label="Reason, for the audit log" value={reason} onChangeText={setReason} />
        <Button label={draft.id ? "Save changes" : "Create campaign"} onPress={save} busy={busy} />
        {draft.id ? <Button label="Cancel editing" variant="secondary" onPress={() => setDraft(EMPTY)} /> : null}
      </View>
      <FormError message={error} />
    </AdminPage>
  );
}

function campaignState(campaign: Campaign): string {
  const now = Date.now();
  if (new Date(campaign.starts_at).getTime() > now) return "scheduled";
  if (new Date(campaign.ends_at).getTime() <= now) return "ended";
  return "running";
}

function dayAfter(date: string): string {
  const next = new Date(`${date}T12:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString().slice(0, 10);
}

/** Midnight in London on that date, whether it's GMT or BST. */
function londonMidnight(date: string): string {
  const noonUtc = new Date(`${date}T12:00:00Z`);
  const londonNoon = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "numeric", hourCycle: "h23" }).format(noonUtc));
  return new Date(noonUtc.getTime() - londonNoon * 60 * 60 * 1000).toISOString();
}

function londonDate(moment: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" }).format(moment);
}
