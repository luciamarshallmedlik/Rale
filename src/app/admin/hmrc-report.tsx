import { useState } from "react";
import { Text, View } from "react-native";

import { AdminPage, adminStyles } from "@/components/admin-page";
import { Button } from "@/components/button";
import { Chip } from "@/components/chip";
import { FormError } from "@/components/form-error";
import { getHmrcReport, hmrcReportCsv } from "@/lib/admin";

const FIRST_YEAR = 2026;

/** T6, Admins only: downloads the annual report of sellers above HMRC's thresholds as a spreadsheet file. */
export default function HmrcReportScreen() {
  const thisYear = Number(new Date().toLocaleDateString("en-GB", { year: "numeric", timeZone: "Europe/London" }));
  const years = Array.from({ length: thisYear - FIRST_YEAR + 1 }, (_, index) => thisYear - index);
  const [year, setYear] = useState(years.length > 1 ? thisYear - 1 : thisYear);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  async function download() {
    setBusy(true);
    setError(null);
    setNote(null);
    const result = await getHmrcReport(year);
    setBusy(false);
    if (!result.ok) {
      return setError(result.message);
    }
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([hmrcReportCsv(result.value)], { type: "text/csv" }));
    link.download = `rale-hmrc-report-${year}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
    setNote(`Downloaded ${result.value.length} sellers for ${year}.`);
  }

  return (
    <AdminPage title="HMRC report">
      <Text style={adminStyles.muted}>
        Sellers with 30 or more sales, or £1,700 or more in sales, in the calendar year. The file holds private tax details: keep it
        somewhere safe and delete it once it&apos;s sent. Each download is in the audit log.
      </Text>
      <View style={adminStyles.choices}>
        {years.map((option) => (
          <Chip key={option} label={String(option)} selected={option === year} onPress={() => setYear(option)} />
        ))}
      </View>
      <FormError message={error} />
      {note ? <Text style={adminStyles.cell}>{note}</Text> : null}
      <Button label={`Download ${year} report`} onPress={download} busy={busy} />
    </AdminPage>
  );
}
