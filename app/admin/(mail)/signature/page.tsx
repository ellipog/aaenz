import { getSignature } from "@/lib/admin/mail";
import SignatureForm from "./signature-form";

export default async function SignaturePage() {
  const { signature, suggested } = await getSignature();
  return (
    <>
      <h1 className="mono m-0 mb-2 text-dim">SIGNATURE</h1>
      <SignatureForm initial={signature} suggested={suggested} />
    </>
  );
}
