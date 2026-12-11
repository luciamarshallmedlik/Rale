import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { Platform } from "react-native";

import type { Result } from "@/lib/listings";
import { supabase } from "@/lib/supabase";

const FAILED = "We couldn't make your file. Check your connection and try again.";

/** A6: everything RALE holds about me, saved as a JSON file. The web downloads it; phones open the share sheet. */
export async function downloadMyData(): Promise<Result<null>> {
  const { data, error } = await supabase.rpc("my_data_export");
  if (error) {
    console.error("Exporting my data failed", error);
    return { ok: false, message: FAILED };
  }
  const contents = JSON.stringify(data, null, 2);
  const name = `rale-my-data-${new Date().toISOString().slice(0, 10)}.json`;
  try {
    if (Platform.OS === "web") {
      const link = document.createElement("a");
      link.href = URL.createObjectURL(new Blob([contents], { type: "application/json" }));
      link.download = name;
      link.click();
      URL.revokeObjectURL(link.href);
      return { ok: true, value: null };
    }
    const file = new File(Paths.cache, name);
    if (file.exists) {
      file.delete();
    }
    file.create();
    file.write(contents);
    await Sharing.shareAsync(file.uri, { mimeType: "application/json", UTI: "public.json", dialogTitle: "Save your RALE data" });
    return { ok: true, value: null };
  } catch (saveError) {
    console.error("Saving my data failed", saveError);
    return { ok: false, message: FAILED };
  }
}
