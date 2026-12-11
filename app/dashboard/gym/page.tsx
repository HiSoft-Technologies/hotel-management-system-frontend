"use client";

import { useEffect, useState } from "react";
import {
  Search,
  Plus,
  Download,
  Check,
  Clock,
  X,
  Loader2,
  ChevronDown,
} from "lucide-react";
import { api, pageMeta } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { useDebouncedValue } from "@/lib/useDebounce";
import { PageState } from "@/components/DataState";
import { Pagination } from "@/components/Pagination";
import { useAppDispatch, useAppSelector } from "@/lib/hooks";
import { CurrencyCode, useCurrency } from "@/lib/currency";
import {
  invalidateGymSubscriptionTypes,
  loadGuests,
  loadGymSubscriptionTypes,
} from "@/lib/slices/referenceSlice";
import type {
  Guest,
  GymSubscription,
  GymSubscriptionType,
  GymPolicy,
} from "@/lib/types";

interface GymData {
  subscriptions: GymSubscription[];
  meta: { total: number; currentPage: number; lastPage: number };
}

export default function GymPage() {
  const currency = useCurrency();
  const user = useAppSelector((s) => s.auth.user);
  const { data: gymPolicy } = useApi<GymPolicy>(() => api.gymPolicy(), []);
  const canCreateSubscription = gymPolicy?.enabled === true && (user?.role === "admin" || (user?.role === "capturer" && user.department === "gym"));
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("All Types");
  const [page, setPage] = useState(1);
  const debouncedSearch = useDebouncedValue(search);

  const dispatch = useAppDispatch();
  const { data, loading, error, reload } = useApi<GymData>(
    async () => {
      const subsRes = await api.gymSubscriptions({
        page,
        search: debouncedSearch || undefined,
        type: typeFilter !== "All Types" ? typeFilter : undefined,
      });
      return {
        subscriptions: subsRes.data ?? [],
        meta: pageMeta(subsRes),
      };
    },
    [page, typeFilter, debouncedSearch]
  );

  const subscriptions = data?.subscriptions ?? [];
  const meta = data?.meta ?? { total: 0, currentPage: 1, lastPage: 1 };

  const subscriptionTypes = useAppSelector(
    (s) => s.reference.gymSubscriptionTypes
  );
  const availableSubscriptionTypes = subscriptionTypes.filter((type) =>
    subForm.customer_type !== "public" || gymPolicy?.public_access !== "day_pass" || type.charge_period === "session"
  );
  const guests = useAppSelector((s) => s.reference.guests);
  const types = subscriptionTypes.map((t) => t.name).sort();

  useEffect(() => {
    dispatch(loadGymSubscriptionTypes());
    dispatch(loadGuests());
  }, [dispatch]);
  const today = new Date().toISOString().slice(0, 10);

  const [showAddModal, setShowAddModal] = useState(false);
  const [showPlanModal, setShowPlanModal] = useState(false);
  const [editingPlanId, setEditingPlanId] = useState<number | null>(null);
  const [planSaving, setPlanSaving] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);
  const [planForm, setPlanForm] = useState({ name: "", charge: "", duration: "1", charge_period: "monthly" as NonNullable<GymSubscriptionType["charge_period"]>, duration_unit: "monthly" as NonNullable<GymSubscriptionType["duration_unit"]> });
  const [subForm, setSubForm] = useState<SubFormState>({
    gym_subscription_type_id: "",
    customer_type: "lodger",
    guest_id: "",
    customer_name: "",
    customer_phone: "",
    start_date: "",
  });
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const openAddModal = () => {
    const initialCustomerType = gymPolicy?.lodger_access === "disabled" ? "public" : "lodger";
    setModalError(null);
    setSubForm({
      gym_subscription_type_id: "",
      customer_type: initialCustomerType,
      guest_id: "",
      customer_name: "",
      customer_phone: "",
      start_date: new Date().toISOString().slice(0, 10),
    });
    setShowAddModal(true);
  };

  const handleSubmit = async () => {
    if (!gymPolicy?.enabled) {
      setModalError("Gym access is disabled for this hotel.");
      return;
    }
    if ((subForm.customer_type === "lodger" && gymPolicy.lodger_access === "disabled") || (subForm.customer_type === "public" && gymPolicy.public_access === "disabled")) {
      setModalError("This customer type is not enabled for gym access.");
      return;
    }
    if (
      !subForm.gym_subscription_type_id ||
      !subForm.start_date ||
      (subForm.customer_type === "lodger" && !subForm.guest_id) ||
      (subForm.customer_type === "public" && !subForm.customer_name.trim())
    ) {
      setModalError(
        "Choose a subscription type and start date, then select a lodger or enter the public member's name."
      );
      return;
    }

    setSaving(true);
    setModalError(null);
    try {
      await api.createGymSubscription({
        gym_subscription_type_id: Number(subForm.gym_subscription_type_id),
        customer_type: subForm.customer_type,
        ...(subForm.customer_type === "lodger"
          ? { guest_id: Number(subForm.guest_id) }
          : {
              customer_name: subForm.customer_name.trim(),
              customer_phone: subForm.customer_phone || null,
            }),
        start_date: subForm.start_date,
      });
      setShowAddModal(false);
      reload();
    } catch (e) {
      setModalError(
        e instanceof Error ? e.message : "Failed to add subscription."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleCreatePlan = async () => {
    if (!planForm.name.trim() || Number(planForm.charge) <= 0 || Number(planForm.duration) < 1) {
      setPlanError("Enter a plan name, public price greater than zero, and duration of at least one.");
      return;
    }
    setPlanSaving(true);
    setPlanError(null);
    try {
      const payload = {
        name: planForm.name.trim(),
        charge: Number(planForm.charge),
        duration: Number(planForm.duration),
        charge_period: planForm.charge_period,
        duration_unit: planForm.duration_unit,
      };
      if (editingPlanId) await api.updateGymSubscriptionType(editingPlanId, payload);
      else await api.createGymSubscriptionType(payload);
      dispatch(invalidateGymSubscriptionTypes());
      dispatch(loadGymSubscriptionTypes());
      setShowPlanModal(false);
      setEditingPlanId(null);
      setPlanForm({ name: "", charge: "", duration: "1", charge_period: "monthly", duration_unit: "monthly" });
    } catch (e) {
      setPlanError(e instanceof Error ? e.message : "Could not create plan.");
    } finally {
      setPlanSaving(false);
    }
  };

  const handleApproveSubscription = async (id: number) => {
    try {
      await api.verifyGymSubscription(id);
      reload();
    } catch (e) {
      window.alert(e instanceof Error ? e.message : "Could not approve subscription.");
    }
  };

  const handleArchiveSubscription = async (id: number) => {
    const reason = window.prompt("Why are you voiding this subscription?");
    if (!reason?.trim()) return;
    try {
      await api.archiveRecord("gym-subscriptions", id, reason.trim());
      reload();
    } catch (e) {
      window.alert(e instanceof Error ? e.message : "Could not void this subscription.");
    }
  };

  if (gymPolicy && !gymPolicy.enabled) {
    return <div className="rounded-xl border border-gray-200 bg-white p-6">
      <h2 className="font-semibold text-gray-900">Gym module disabled</h2>
      <p className="mt-1 text-sm text-gray-500">This hotel has disabled gym services. Existing records are retained. An administrator can enable the module in Organization Settings.</p>
    </div>;
  }

  return (
    <div className="space-y-6">
      <p className="text-sm text-gray-500">
        Manage active memberships, renewals, and verifications.
      </p>

      {/* Actions Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-1">
          <div className="relative flex-1 max-w-xs">
            <Search
              size={18}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
            />
            <input
              type="text"
              placeholder="Search members..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="w-full pl-10 pr-4 py-2 rounded-lg border border-gray-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
          <select
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-lg border border-gray-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            <option>All Types</option>
            {types.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-2">
          {user?.role === "admin" && <button onClick={() => { setPlanError(null); setEditingPlanId(null); setPlanForm({ name: "", charge: "", duration: "1", charge_period: "monthly", duration_unit: "monthly" }); setShowPlanModal(true); }} className="flex items-center gap-2 px-4 py-2 border border-gray-200 text-gray-600 rounded-lg text-sm hover:bg-gray-50">Manage plans</button>}
          <button className="flex items-center gap-2 px-4 py-2 border border-gray-200 text-gray-600 rounded-lg text-sm hover:bg-gray-50 transition-colors">
            <Download size={16} />
            Export
          </button>
          {canCreateSubscription && <button
            onClick={openAddModal}
            className="flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded-lg text-sm font-medium hover:bg-emerald-700 transition-colors"
          >
            <Plus size={18} />
            + New Subscription
          </button>}
        </div>
      </div>

      <PageState
        loading={loading}
        error={error}
        onRetry={reload}
        empty={subscriptions.length === 0}
      >
        {/* Table */}
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-200 bg-gray-50">
                  <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Member Name
                  </th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Type
                  </th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Start Date
                  </th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Expiry Date
                  </th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Charge
                  </th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Status
                  </th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Verification
                  </th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {subscriptions.map((sub) => {
                  const memberName = sub.customer_name || (sub.guest?.full_name
                    ? sub.guest.full_name
                    : [sub.guest?.first_name, sub.guest?.last_name]
                        .filter(Boolean)
                        .join(" "));
                  const active = sub.start_date <= today && sub.end_date >= today;
                  const verified = sub.verified_by != null;
                  return (
                    <tr key={sub.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-4 py-3">
                        <p className="text-sm font-medium text-gray-800">
                          {memberName || "—"}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <span className="text-sm text-gray-700">
                          {sub.subscription_type?.name ?? "—"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-600">
                        {sub.start_date}
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-600">
                        {sub.end_date}
                      </td>
                      <td className="px-4 py-3 text-sm font-medium text-gray-800">
                        {sub.customer_type === "lodger" ? "Free" : <>
                          <span><CurrencyCode /> {Number(sub.charge_per_period ?? sub.charge ?? 0).toFixed(2)} / {sub.subscription_type?.charge_period ?? "billing period"}</span>
                          {(sub.billing_period_count ?? 1) > 1 && <span className="block text-xs font-normal text-gray-500">{sub.billing_period_count} periods · total <CurrencyCode /> {Number(sub.total_charge ?? sub.charge).toFixed(2)}</span>}
                        </>}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${
                            active
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-red-100 text-red-700"
                          }`}
                        >
                          {active ? <Check size={12} /> : <Clock size={12} />}
                          {active ? "Active" : "Expired"}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium ${
                            verified
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-amber-50 text-amber-700"
                          }`}
                        >
                          {verified ? <Check size={12} /> : <Clock size={12} />}
                          {verified ? "Verified" : "Awaiting Review"}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {(user?.role === "admin" || user?.role === "approver") &&
                          sub.verified_by == null && sub.captured_by !== user?.id && (
                            <button onClick={() => handleApproveSubscription(sub.id)} className="px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-700 text-xs font-medium hover:bg-emerald-100">
                              Approve
                            </button>
                          )}
                        {user?.role === "admin" && <button onClick={() => handleArchiveSubscription(sub.id)} className="ml-2 rounded-md bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-100">Void</button>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination
            currentPage={meta.currentPage}
            lastPage={meta.lastPage}
            total={meta.total}
            shown={subscriptions.length}
            loading={loading}
            onPageChange={setPage}
          />
        </div>
      </PageState>

      {showAddModal && (
        <AddSubscriptionModal
          subscriptionTypes={availableSubscriptionTypes}
          guests={guests}
          form={subForm}
          setForm={setSubForm}
          policy={gymPolicy}
          error={modalError}
          saving={saving}
          onClose={() => setShowAddModal(false)}
          onSubmit={handleSubmit}
        />
      )}
      {showPlanModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setShowPlanModal(false)}>
          <div className="w-full max-w-md rounded-xl border border-gray-200 bg-white shadow-xl" onClick={(event) => event.stopPropagation()}>
            <div className="border-b border-gray-100 px-5 py-4"><h3 className="font-semibold text-gray-800">{editingPlanId ? "Edit gym plan" : "Manage gym plans"}</h3></div>
            <div className="space-y-4 p-5">
              {!editingPlanId && subscriptionTypes.length > 0 && <div className="space-y-2 border-b border-gray-100 pb-4">
                <p className="text-sm font-medium text-gray-700">Existing plans</p>
                {subscriptionTypes.map((type) => <div key={type.id} className="flex items-center justify-between gap-3 text-sm">
                  <span className="text-gray-600">{type.name} · {type.duration} {type.duration_unit ?? "monthly"} · <CurrencyCode /> {Number(type.charge).toFixed(2)} / {type.charge_period ?? "billing period"}</span>
                  <button onClick={() => { setEditingPlanId(type.id); setPlanForm({ name: type.name, charge: String(type.charge), duration: String(type.duration), charge_period: type.charge_period ?? "daily", duration_unit: type.duration_unit ?? "monthly" }); }} className="text-emerald-700 hover:underline">Edit</button>
                </div>)}
              </div>}
              <label className="block text-sm font-medium text-gray-700">Plan name
                <input value={planForm.name} onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })} className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2" />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block text-sm font-medium text-gray-700">Length
                  <input type="number" min="1" value={planForm.duration} onChange={(e) => setPlanForm({ ...planForm, duration: e.target.value })} className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2" />
                </label>
                <label className="block text-sm font-medium text-gray-700">Billing period
                  <select value={planForm.charge_period} onChange={(e) => setPlanForm({ ...planForm, charge_period: e.target.value as NonNullable<GymSubscriptionType["charge_period"]> })} className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2">
                    <option value="session">Session</option><option value="daily">Day</option><option value="weekly">Week</option><option value="monthly">Month</option><option value="annually">Year</option>
                  </select>
                </label>
              </div>
              <label className="block text-sm font-medium text-gray-700">Subscription length unit
                <select value={planForm.duration_unit} onChange={(e) => setPlanForm({ ...planForm, duration_unit: e.target.value as NonNullable<GymSubscriptionType["duration_unit"]> })} className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2">
                  <option value="session">Sessions</option><option value="daily">Days</option><option value="weekly">Weeks</option><option value="monthly">Months</option><option value="annually">Years</option>
                </select>
              </label>
              <label className="block text-sm font-medium text-gray-700">Price per billing period (<CurrencyCode />)
                <input type="number" min="0.01" step="0.01" value={planForm.charge} onChange={(e) => setPlanForm({ ...planForm, charge: e.target.value })} className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2" />
              </label>
              <p className="text-xs text-gray-500">Lodge guests are free. Public members are charged this amount for each billing period within the subscription length.</p>
              {planError && <p className="text-sm text-red-600">{planError}</p>}
            </div>
            <div className="flex justify-end gap-3 border-t border-gray-100 px-5 py-4">
              <button onClick={() => { setShowPlanModal(false); setEditingPlanId(null); }} className="rounded-lg border border-gray-200 px-4 py-2 text-sm text-gray-600">Cancel</button>
              <button onClick={handleCreatePlan} disabled={planSaving} className="flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">{planSaving && <Loader2 size={15} className="animate-spin" />} {editingPlanId ? "Save changes" : "Save plan"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

type SubFormState = {
  gym_subscription_type_id: string;
  customer_type: "lodger" | "public";
  guest_id: string;
  customer_name: string;
  customer_phone: string;
  start_date: string;
};

function guestName(g: Guest) {
  return (
    g.full_name ||
    [g.first_name, g.last_name].filter(Boolean).join(" ")
  );
}

function AddSubscriptionModal({
  subscriptionTypes,
  guests,
  form,
  setForm,
  policy,
  error,
  saving,
  onClose,
  onSubmit,
}: {
  subscriptionTypes: GymSubscriptionType[];
  guests: Guest[];
  form: SubFormState;
  setForm: (form: SubFormState) => void;
  policy?: GymPolicy | null;
  error: string | null;
  saving: boolean;
  onClose: () => void;
  onSubmit: () => void;
}) {
  const currency = useCurrency();
  const [guestDropdownOpen, setGuestDropdownOpen] = useState(false);
  const [guestSearch, setGuestSearch] = useState("");

  const selectedGuest =
    guests.find((g) => g.id === Number(form.guest_id)) ?? null;
  const filteredGuests = guests.filter((g) => {
    const q = guestSearch.toLowerCase();
    if (!q) return true;
    return guestName(g).toLowerCase().includes(q);
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white rounded-xl border border-gray-200 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <h3 className="font-semibold text-gray-800">New Subscription</h3>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400"
          >
            <X size={18} />
          </button>
        </div>
        <div className="p-5 space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Subscription Type *
            </label>
            <select
              value={form.gym_subscription_type_id}
              onChange={(e) => {
                setForm({
                  ...form,
                  gym_subscription_type_id: e.target.value,
                });
              }}
              className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="">Select a type</option>
              {subscriptionTypes.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} — <CurrencyCode /> {Number(t.charge ?? 0).toFixed(2)} / {t.charge_period ?? "billing period"}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Member Type *
            </label>
            <select
              value={form.customer_type}
              onChange={(e) => setForm({
                ...form,
                customer_type: e.target.value as "lodger" | "public",
                gym_subscription_type_id: "",
                guest_id: "",
                customer_name: "",
                customer_phone: "",
              })}
              className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm"
            >
              {policy?.lodger_access !== "disabled" && <option value="lodger">Lodge guest ({policy?.lodger_access === "free" ? "free" : "paid plan"})</option>}
              {policy?.public_access !== "disabled" && <option value="public">Public member ({policy?.public_access === "free" ? "free" : policy?.public_access === "day_pass" ? "day pass" : "subscription"})</option>}
            </select>
          </div>
          {form.customer_type === "lodger" ? (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Guest *
            </label>
            <div className="relative">
              <button
                type="button"
                onClick={() => setGuestDropdownOpen((o) => !o)}
                className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm text-left focus:outline-none focus:ring-2 focus:ring-emerald-500 flex items-center justify-between"
              >
                <span
                  className={
                    selectedGuest ? "text-gray-800" : "text-gray-400"
                  }
                >
                  {selectedGuest ? guestName(selectedGuest) : "Select a guest"}
                </span>
                <ChevronDown size={16} className="text-gray-400" />
              </button>
              {guestDropdownOpen && (
                <div className="absolute z-10 mt-1 w-full bg-white rounded-lg border border-gray-200 shadow-lg">
                  <div className="p-2 border-b border-gray-100">
                    <input
                      type="text"
                      placeholder="Search guests..."
                      value={guestSearch}
                      onChange={(e) => setGuestSearch(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-md border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                  <div className="max-h-60 overflow-y-auto">
                    {filteredGuests.length === 0 ? (
                      <p className="px-3 py-2 text-sm text-gray-400">
                        No guests found.
                      </p>
                    ) : (
                      filteredGuests.map((g) => (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => {
                            setForm({ ...form, guest_id: String(g.id) });
                            setGuestDropdownOpen(false);
                            setGuestSearch("");
                          }}
                          className={`w-full text-left px-3 py-2 text-sm hover:bg-gray-50 ${
                            Number(form.guest_id) === g.id
                              ? "bg-emerald-50"
                              : ""
                          }`}
                        >
                          {guestName(g)}
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-sm font-medium text-gray-700">Public member name *
                <input value={form.customer_name} onChange={(e) => setForm({ ...form, customer_name: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-lg border border-gray-200 text-sm" />
              </label>
              <label className="block text-sm font-medium text-gray-700">Phone (optional)
                <input value={form.customer_phone} onChange={(e) => setForm({ ...form, customer_phone: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-lg border border-gray-200 text-sm" />
              </label>
            </div>
          )}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Start Date *
            </label>
            <input
              type="date"
              value={form.start_date}
              onChange={(e) => setForm({ ...form, start_date: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
          <p className="text-xs text-gray-500">
            {form.customer_type === "lodger"
              ? policy?.lodger_access === "free" ? "Lodge guests use the gym free. The system calculates access dates from the selected plan." : `Lodge guest price: ${currency} ${Number(subscriptionTypes.find((type) => type.id === Number(form.gym_subscription_type_id))?.charge ?? 0)} per plan period.`
              : policy?.public_access === "free" ? "Public gym access is free. The selected plan controls its access length." : `Public member fee: ${currency} ${Number(subscriptionTypes.find((type) => type.id === Number(form.gym_subscription_type_id))?.charge ?? 0)} per ${subscriptionTypes.find((type) => type.id === Number(form.gym_subscription_type_id))?.charge_period ?? "billing period"}.`}
          </p>
        </div>
        {error && (
          <div className="mx-5 mb-4 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
            {error}
          </div>
        )}
        <div className="flex gap-3 px-5 py-4 border-t border-gray-100">
          <button
            onClick={onClose}
            className="flex-1 py-2.5 px-4 border border-gray-200 text-gray-600 rounded-lg text-sm font-medium hover:bg-gray-50 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={onSubmit}
            disabled={saving}
            className="flex-1 py-2.5 px-4 bg-emerald-600 text-white rounded-lg text-sm font-medium hover:bg-emerald-700 disabled:opacity-60 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
          >
            {saving ? (
              <>
                <Loader2 size={16} className="animate-spin" />
                Saving...
              </>
            ) : (
              "Save"
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
