import { useEffect, useState } from "react";
import { Text, View } from "react-native";

import { AdminPage, adminStyles } from "@/components/admin-page";
import { Button } from "@/components/button";
import { FormError } from "@/components/form-error";
import { TextField } from "@/components/text-field";
import { type AdminBrand, getAdminBrands, setBrandBan, useTeamRole } from "@/lib/admin";

/** T3: the banned brands list. Admins ban or allow a brand with a reason; sellers whose listings are hidden are told. */
export default function BrandsScreen() {
  const role = useTeamRole();
  const [search, setSearch] = useState("");
  const [reason, setReason] = useState("");
  const [brands, setBrands] = useState<AdminBrand[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let current = true;
    getAdminBrands(search).then((result) => {
      if (current) {
        setError(result.ok ? null : result.message);
        setBrands(result.ok ? result.value : []);
      }
    });
    return () => {
      current = false;
    };
  }, [search, version]);

  async function change(brand: AdminBrand) {
    if (!reason.trim()) {
      return setError(`Write why you're ${brand.is_banned ? "allowing" : "banning"} ${brand.name} first.`);
    }
    const result = await setBrandBan(brand.id, !brand.is_banned, reason);
    if (!result.ok) {
      return setError(result.message);
    }
    setReason("");
    setVersion((previous) => previous + 1);
  }

  return (
    <AdminPage title="Brands">
      <View style={adminStyles.form}>
        <TextField label="Search brands" value={search} onChangeText={setSearch} autoCapitalize="none" />
        {role === "admin" ? <TextField label="Reason, shown to affected sellers" value={reason} onChangeText={setReason} /> : null}
      </View>
      <FormError message={error} />
      {brands.map((brand) => (
        <View key={brand.id} style={adminStyles.row}>
          <Text style={adminStyles.cell}>{brand.name}</Text>
          <Text style={adminStyles.cell}>{brand.is_banned ? `Banned: ${brand.ban_reason ?? ""}` : `${brand.live_listings} live listings`}</Text>
          {role === "admin" ? (
            <Button label={brand.is_banned ? `Allow ${brand.name}` : `Ban ${brand.name}`} variant="secondary" onPress={() => change(brand)} />
          ) : null}
        </View>
      ))}
    </AdminPage>
  );
}
