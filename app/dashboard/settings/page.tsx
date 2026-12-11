"use client";

import { CurrencyCode } from "@/lib/currency";
import { useEffect, useState } from "react";
import { Loader2, Save } from "lucide-react";
import { api } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { PageState } from "@/components/DataState";
import type { GymPolicy, LateCheckoutPolicy } from "@/lib/types";
import { useCurrency } from "@/lib/currency";

export default function SettingsPage() {
  const { data, loading, error, reload } = useApi<LateCheckoutPolicy>(
    () => api.lateCheckoutPolicy(),
    []
  );

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-gray-900">Organization settings</h2>
        <p className="mt-1 text-sm text-gray-500">Configure the lodge’s late-checkout policy.</p>
      </div>
      <CurrencySettings />
      <ArchiveHistory />
      <PageState loading={loading} error={error} onRetry={reload} empty={!data}>
        {data && <LateCheckoutForm key={JSON.stringify(data)} initial={data} />}
      </PageState>
      <DepartmentApprovers />
      <GymSettings />
    </div>
  );
}

function ArchiveHistory() {
  const { data, loading, error, reload } = useApi(async () => api.auditLogs({ per_page: 25, event: "archived" }));
  const entries = data?.data ?? [];
  return <section className="space-y-3 rounded-xl border border-gray-200 bg-white p-5">
    <div><h3 className="font-semibold text-gray-900">Archived record history</h3>
      <p className="mt-1 text-sm text-gray-500">Recent archived records and the reason recorded by the administrator.</p></div>
    {loading && <p className="text-sm text-gray-500">Loading archive history…</p>}
    {error && <p className="text-sm text-red-600">{error} <button onClick={reload} className="underline">Retry</button></p>}
    {!loading && !error && entries.length === 0 && <p className="text-sm text-gray-400">No recent archived records.</p>}
    {entries.length > 0 && <div className="overflow-x-auto"><table className="w-full text-left text-sm">
      <thead className="text-xs uppercase text-gray-500"><tr><th className="py-2 pr-4">Record</th><th className="py-2 pr-4">Reason</th><th className="py-2 pr-4">By</th><th className="py-2">Date</th></tr></thead>
      <tbody className="divide-y divide-gray-100">{entries.map((entry, index) => {
        const after = entry.after as Record<string, unknown> | null;
        const actor = entry.actor as { name?: string } | null;
        return <tr key={`${String(entry.id ?? index)}`}><td className="py-2 pr-4 text-gray-700">{String(entry.subject_type ?? "Record").split("\\").pop()} #{String(entry.subject_id ?? "")}</td><td className="py-2 pr-4 text-gray-600">{String(after?.archive_reason ?? "—")}</td><td className="py-2 pr-4 text-gray-600">{actor?.name ?? "—"}</td><td className="py-2 text-gray-500">{String(entry.created_at ?? "")}</td></tr>;
      })}</tbody>
    </table></div>}
  </section>;
}

function CurrencySettings() {
  const current = useCurrency();
  const [currency, setCurrency] = useState(current);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => setCurrency(current), [current]);
  const save = async () => {
    if (!/^[A-Z]{3}$/.test(currency)) {
      setMessage("Enter a three-letter currency code, such as USD or EUR.");
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      const updated = await api.updateHotelCurrency(currency);
      setCurrency(updated);
      window.dispatchEvent(new CustomEvent("hms-currency-change", { detail: updated }));
      setMessage("Hotel currency saved.");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Could not save the currency.");
    } finally {
      setSaving(false);
    }
  };
  return <section className="space-y-3 rounded-xl border border-gray-200 bg-white p-5">
    <div><h3 className="font-semibold text-gray-900">Hotel currency</h3>
      <p className="mt-1 text-sm text-gray-500">Set the three-letter currency code used for monetary values throughout the system.</p></div>
    <div className="flex flex-wrap items-center gap-3">
      <input aria-label="Currency code" maxLength={3} value={currency} onChange={(e) => setCurrency(e.target.value.toUpperCase())} className="w-28 rounded-lg border border-gray-200 px-3 py-2 font-mono uppercase" />
      <button onClick={save} disabled={saving || currency === current} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">{saving ? "Saving…" : "Save currency"}</button>
      {message && <p role="status" className="text-sm text-gray-600">{message}</p>}
    </div>
  </section>;
}

function GymSettings() {
  const { data, loading, error, reload } = useApi<GymPolicy>(() => api.gymPolicy(), []);
  return (
    <section className="space-y-4 rounded-xl border border-gray-200 bg-white p-5">
      <div>
        <h3 className="font-semibold text-gray-900">Gym module and access</h3>
        <p className="mt-1 text-sm text-gray-500">Enable the gym only for hotels that offer it, then choose how lodgers and public members access it.</p>
      </div>
      <PageState loading={loading} error={error} onRetry={reload} empty={!data}>
        {data && <GymPolicyForm key={JSON.stringify(data)} initial={data} />}
      </PageState>
    </section>
  );
}

function GymPolicyForm({ initial }: { initial: GymPolicy }) {
  const [policy, setPolicy] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const save = async () => {
    setSaving(true);
    setMessage(null);
    try {
      setPolicy(await api.updateGymPolicy(policy));
      setMessage("Gym access settings saved.");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Could not save gym settings.");
    } finally {
      setSaving(false);
    }
  };

  return <div className="space-y-4">
    <label className="flex items-center justify-between gap-3 text-sm font-medium text-gray-800">
      This hotel offers a gym
      <input type="checkbox" checked={policy.enabled} onChange={(e) => setPolicy({ ...policy, enabled: e.target.checked })} className="h-4 w-4 accent-emerald-600" />
    </label>
    {policy.enabled && <div className="grid gap-4 sm:grid-cols-2">
      <label className="text-sm font-medium text-gray-700">Lodger access
        <select value={policy.lodger_access} onChange={(e) => setPolicy({ ...policy, lodger_access: e.target.value as GymPolicy["lodger_access"] })} className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2">
          <option value="free">Free</option><option value="paid">Paid plan</option><option value="disabled">No access</option>
        </select>
      </label>
      <label className="text-sm font-medium text-gray-700">Public access
        <select value={policy.public_access} onChange={(e) => setPolicy({ ...policy, public_access: e.target.value as GymPolicy["public_access"] })} className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2">
          <option value="subscription">Subscription plans</option><option value="day_pass">Single-visit passes</option><option value="free">Free access</option><option value="disabled">No access</option>
        </select>
      </label>
    </div>}
    {policy.public_access === "day_pass" && policy.enabled && <p className="text-xs text-gray-500">Create a gym plan with a session billing period and session duration to set the day-pass price.</p>}
    {!policy.enabled && <p className="text-xs text-gray-500">The gym screens and API will be unavailable. Existing gym records will be retained.</p>}
    <div className="flex items-center justify-between gap-3 border-t border-gray-100 pt-4">
      {message && <p className="text-sm text-gray-600">{message}</p>}
      <button onClick={save} disabled={saving} className="ml-auto rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">{saving ? "Saving…" : "Save gym settings"}</button>
    </div>
  </div>;
}

const departments = ["rooms", "restaurant", "bar", "gym", "spa", "swimming_pool", "hall"];

function DepartmentApprovers() {
  const { data, loading, error, reload } = useApi(async () => {
    const [usersResponse, approvers] = await Promise.all([
      api.allUsers(),
      api.departmentApprovers(),
    ]);
    return { users: usersResponse.data, approvers };
  }, []);
  const [approvers, setApprovers] = useState<Record<string, number[]> | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const selected = approvers ?? data?.approvers ?? {};
  const toggle = (department: string, id: number) => {
    const current = selected[department] ?? [];
    setApprovers({
      ...selected,
      [department]: current.includes(id)
        ? current.filter((userId) => userId !== id)
        : [...current, id],
    });
  };
  const save = async () => {
    setSaving(true);
    setMessage(null);
    try {
      const updated = await api.updateDepartmentApprovers(selected);
      setApprovers(updated);
      setMessage("Department approvers saved.");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Could not save approvers.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="space-y-4 rounded-xl border border-gray-200 bg-white p-5">
      <div>
        <h3 className="font-semibold text-gray-900">Department approvers</h3>
        <p className="mt-1 text-sm text-gray-500">Choose who can approve records in each department. Record initiators cannot approve their own submissions.</p>
      </div>
      {loading && <p className="text-sm text-gray-500">Loading users and approvers…</p>}
      {error && <div className="text-sm text-red-600">{error} <button onClick={reload} className="underline">Retry</button></div>}
      {data && departments.map((department) => {
        const eligible = data.users.filter((user) => user.status === "active" && user.department === department);
        return (
          <fieldset key={department} className="rounded-lg border border-gray-100 p-3">
            <legend className="px-1 text-sm font-medium capitalize text-gray-700">{department.replaceAll("_", " ")}</legend>
            {eligible.length === 0 ? <p className="text-xs text-gray-400">No active users assigned to this department.</p> : (
              <div className="grid gap-2 sm:grid-cols-2">
                {eligible.map((user) => <label key={user.id} className="flex items-center gap-2 text-sm text-gray-600">
                  <input type="checkbox" checked={(selected[department] ?? []).includes(user.id)} onChange={() => toggle(department, user.id)} className="accent-emerald-600" />
                  {user.name} <span className="text-xs text-gray-400">({user.role})</span>
                </label>)}
              </div>
            )}
          </fieldset>
        );
      })}
      {data && <div className="flex items-center justify-between gap-3 border-t border-gray-100 pt-4">
        {message && <p className="text-sm text-gray-600">{message}</p>}
        <button onClick={save} disabled={saving || loading} className="ml-auto rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">{saving ? "Saving…" : "Save approvers"}</button>
      </div>}
    </section>
  );
}

function LateCheckoutForm({ initial }: { initial: LateCheckoutPolicy }) {
  const [policy, setPolicy] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const save = async () => {
    setSaving(true);
    setMessage(null);
    try {
      const updated = await api.updateLateCheckoutPolicy(policy);
      setPolicy(updated);
      setMessage("Late-checkout policy saved.");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Could not save the policy.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="space-y-5 rounded-xl border border-gray-200 bg-white p-5">
      <label className="flex items-center justify-between gap-4 text-sm font-medium text-gray-800">
        Apply late-checkout charges
        <input type="checkbox" checked={policy.enabled} onChange={(e) => setPolicy({ ...policy, enabled: e.target.checked })} className="h-4 w-4 accent-emerald-600" />
      </label>
      <label className="block text-sm font-medium text-gray-700">
        Grace period (minutes)
        <input type="number" min="0" value={policy.grace_minutes} onChange={(e) => setPolicy({ ...policy, grace_minutes: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2" />
      </label>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className="block text-sm font-medium text-gray-700">Charge method
          <select value={policy.charge_mode} onChange={(e) => setPolicy({ ...policy, charge_mode: e.target.value as LateCheckoutPolicy["charge_mode"] })} className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2">
            <option value="hourly">Per hour</option><option value="flat">Flat fee</option>
          </select>
        </label>
        <label className="block text-sm font-medium text-gray-700">Rounding for partial hours
          <select value={policy.rounding} onChange={(e) => setPolicy({ ...policy, rounding: e.target.value as LateCheckoutPolicy["rounding"] })} className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2">
            <option value="ceil">Round up</option><option value="floor">Round down</option>
          </select>
        </label>
      </div>
      {policy.charge_mode === "hourly" ? (
        <div className="space-y-4 rounded-lg bg-gray-50 p-4">
          <label className="block text-sm font-medium text-gray-700">Hourly rate basis
            <select value={policy.rate_basis} onChange={(e) => setPolicy({ ...policy, rate_basis: e.target.value as LateCheckoutPolicy["rate_basis"] })} className="mt-1 w-full rounded-lg border border-gray-200 bg-white px-3 py-2">
              <option value="room_nightly_rate">Room’s nightly rate per late hour</option><option value="fixed_hourly_rate">Fixed hourly amount</option>
            </select>
          </label>
          {policy.rate_basis === "fixed_hourly_rate" && <label className="block text-sm font-medium text-gray-700">Fixed hourly rate (<CurrencyCode />)
            <input type="number" min="0" step="0.01" value={policy.hourly_rate} onChange={(e) => setPolicy({ ...policy, hourly_rate: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-gray-200 bg-white px-3 py-2" />
          </label>}
        </div>
      ) : (
        <label className="block text-sm font-medium text-gray-700">Flat fee (<CurrencyCode />)
          <input type="number" min="0" step="0.01" value={policy.flat_fee} onChange={(e) => setPolicy({ ...policy, flat_fee: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2" />
        </label>
      )}
      <label className="block text-sm font-medium text-gray-700">Maximum charge (optional, <CurrencyCode />)
        <input type="number" min="0" step="0.01" value={policy.maximum_charge ?? ""} onChange={(e) => setPolicy({ ...policy, maximum_charge: e.target.value === "" ? null : Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2" />
      </label>
      <div className="flex items-center justify-between gap-4 border-t border-gray-100 pt-4">
        {message && <p className="text-sm text-gray-600">{message}</p>}
        <button onClick={save} disabled={saving} className="ml-auto flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
          {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />} Save policy
        </button>
      </div>
    </section>
  );
}
