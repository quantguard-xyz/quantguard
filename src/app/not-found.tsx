import Link from "next/link";

export default function NotFound() {
  return (
    <div className="qg-wrap grid justify-items-start gap-5 py-28">
      <p className="qg-label">404</p>
      <h1 className="qg-display">Nothing at this address</h1>
      <p className="qg-lead">The page does not exist, or the round has not been anchored.</p>
      <Link href="/" className="qg-pill solid">
        Back to the start
      </Link>
    </div>
  );
}
