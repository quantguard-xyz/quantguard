import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { DeployPanel } from "@/app/deploy/DeployPanel";
import { CONTRACTS } from "@/config/contracts";
import bytecode from "@/lib/contracts/bytecode.json";

export const dynamic = "force-dynamic";
export const metadata = { title: "Deploy (owner, local only)", robots: { index: false, follow: false } };

// Owner tool, local only: on any public host this route is a 404.
const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

export default async function DeployPage() {
  const host = (await headers()).get("host") ?? "";
  if (!LOCAL_HOST.test(host)) notFound();
  return (
    <div className="qg-wrap grid gap-6 py-16">
      <p className="qg-label">Owner tool · localhost only</p>
      <h1 className="qg-h2">Deploy QguardLedger</h1>
      <div className="qg-prose max-w-[820px]">
        <p>
          Sends the creation code below from your connected wallet. The contract has no constructor arguments, no owner and no admin: after deployment nobody,
          including the deployer, has any special power. Compare the sha256 below with <code>npm run contracts:artifacts</code> from a fresh <code>forge build</code>.
        </p>
        <p>
          Creation code: {(bytecode.QguardLedger.length - 2) / 2} bytes, sha256 <code>{bytecode.sha256}</code>
        </p>
        <p>Currently configured: {CONTRACTS.ledger ? <code>{CONTRACTS.ledger}</code> : "no ledger address in src/config/contracts.ts"}.</p>
      </div>
      <DeployPanel bytecode={bytecode.QguardLedger} />
    </div>
  );
}
