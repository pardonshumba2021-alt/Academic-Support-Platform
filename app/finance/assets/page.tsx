import { loadAssetRegisterData } from "@/lib/accounting/loader";
import AssetRegisterWorkspace from "@/components/workspace/AssetRegisterWorkspace";

export const dynamic = "force-dynamic";
export const metadata = { title: "Fixed & Business Asset Register (IAS 16)" };

export default async function Page() {
  const data = await loadAssetRegisterData();
  return <AssetRegisterWorkspace {...data} />;
}
