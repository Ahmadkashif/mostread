"use client";
import { Field, Form } from "./form";
import { send } from "./send";
export function RemarkForm({ token }: { token: string }) {
  return <Form button="Send" action={async (v, f) => { await send(`/api/shared/${token}`, { remark: v.remark, name: v.name, website: v.website }); f.reset(); return "Thank you. They can read it now."; }}><p data-part="field"><label htmlFor="remark">What you found</label><textarea id="remark" name="remark" rows={5} maxLength={2000} required /></p><Field label="Your name (optional)" name="name" required={false} maxLength={100} autoComplete="name" /><p className="trap" aria-hidden="true"><label>Leave this empty <input name="website" tabIndex={-1} autoComplete="off" /></label></p></Form>;
}
