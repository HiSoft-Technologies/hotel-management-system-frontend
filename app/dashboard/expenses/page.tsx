"use client";

import { CurrencyCode } from "@/lib/currency";
import { useState } from "react";
import { Plus, ReceiptText, Loader2 } from "lucide-react";
import { api } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import { useAppSelector } from "@/lib/hooks";
import { PageState } from "@/components/DataState";
import type { DepartmentExpense, ExpenseCategory } from "@/lib/types";

const departments = [
  ["rooms", "Rooms"],
  ["restaurant", "Restaurant"],
  ["bar", "Bar"],
  ["gym", "Gym"],
  ["spa", "Spa"],
  ["swimming_pool", "Pool"],
  ["hall", "Conference"],
];

export default function ExpensesPage() {
  const user = useAppSelector((state) => state.auth.user);
  const isAdmin = user?.role === "admin";
  const canCreate = isAdmin || user?.role === "capturer";
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [categoryName, setCategoryName] = useState("");
  const [categorySaving, setCategorySaving] = useState(false);
  const [form, setForm] = useState({
    expense_category_id: "",
    department: user?.department ?? "rooms",
    expense_date: new Date().toISOString().slice(0, 10),
    amount: "",
    receipt_reference: "",
    description: "",
  });

  const { data, loading, error, reload } = useApi<{
    expenses: DepartmentExpense[];
    categories: ExpenseCategory[];
  }>(async () => {
    const [expenses, categories] = await Promise.all([
      api.departmentExpenses(),
      api.expenseCategories(),
    ]);
    return { expenses: expenses.data ?? [], categories: categories.data ?? [] };
  }, []);

  const expenses = data?.expenses ?? [];
  const categories = data?.categories ?? [];

  const submitExpense = async () => {
    if (!form.expense_category_id || !form.expense_date || Number(form.amount) <= 0) {
      setFormError("Choose a category, date, and amount greater than zero.");
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      await api.createDepartmentExpense({
        ...form,
        expense_category_id: Number(form.expense_category_id),
        amount: Number(form.amount),
      });
      setShowForm(false);
      setForm({ ...form, amount: "", receipt_reference: "", description: "" });
      reload();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : "Could not save expense.");
    } finally {
      setSaving(false);
    }
  };

  const archiveExpense = async (id: number) => {
    const reason = window.prompt("Why are you voiding this expense?");
    if (!reason?.trim()) return;
    try {
      await api.archiveRecord("department-expenses", id, reason.trim());
      reload();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : "Could not void this expense.");
    }
  };

  const addCategory = async () => {
    const name = categoryName.trim();
    if (!name) return;
    setCategorySaving(true);
    setFormError(null);
    try {
      await api.createExpenseCategory(name);
      setCategoryName("");
      reload();
    } catch (e) {
      setFormError(e instanceof Error ? e.message : "Could not add category.");
    } finally {
      setCategorySaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-gray-900">Department expenses</h2>
          <p className="mt-1 text-sm text-gray-500">Record expenses with a shared category, date, amount, and receipt reference.</p>
        </div>
        {canCreate && (
          <button onClick={() => { setFormError(null); setShowForm(true); }} className="flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700">
            <Plus size={17} /> Add expense
          </button>
        )}
      </div>

      {isAdmin && (
        <div className="flex flex-wrap items-end gap-3 rounded-xl border border-gray-200 bg-white p-4">
          <div className="flex-1 min-w-56">
            <label htmlFor="expense-category" className="mb-1 block text-sm font-medium text-gray-700">Add a shared expense category</label>
            <input id="expense-category" value={categoryName} onChange={(e) => setCategoryName(e.target.value)} className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm" placeholder="e.g. Maintenance" />
          </div>
          <button onClick={addCategory} disabled={categorySaving || !categoryName.trim()} className="flex items-center gap-2 rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50">
            {categorySaving && <Loader2 size={15} className="animate-spin" />} Add category
          </button>
        </div>
      )}

      {formError && !showForm && <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{formError}</p>}
      <PageState loading={loading} error={error} onRetry={reload} empty={expenses.length === 0}>
        <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr className="border-b border-gray-200 text-left text-xs uppercase tracking-wide text-gray-500">
                  <th className="px-4 py-3">Department</th><th className="px-4 py-3">Category</th><th className="px-4 py-3">Date</th><th className="px-4 py-3">Amount</th><th className="px-4 py-3">Receipt / reference</th><th className="px-4 py-3">Captured by</th>{isAdmin && <th className="px-4 py-3" />}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {expenses.map((expense) => (
                  <tr key={expense.id} className="text-sm text-gray-700">
                    <td className="px-4 py-3 capitalize">{expense.department.replaceAll("_", " ")}</td>
                    <td className="px-4 py-3">{expense.category?.name ?? "â€”"}</td>
                    <td className="px-4 py-3">{expense.expense_date}</td>
                    <td className="px-4 py-3 font-medium"><CurrencyCode /> {Number(expense.amount).toFixed(2)}</td>
                    <td className="px-4 py-3">{expense.receipt_reference || "â€”"}</td>
                    <td className="px-4 py-3">{expense.captured_by_user?.name ?? "â€”"}</td>
                    {isAdmin && <td className="px-4 py-3"><button onClick={() => archiveExpense(expense.id)} className="rounded-md bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-100">Void</button></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {expenses.length === 0 && !loading && <div className="py-8 text-center text-sm text-gray-400"><ReceiptText className="mx-auto mb-2" size={22} />No expenses recorded yet.</div>}
        </div>
      </PageState>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setShowForm(false)}>
          <div className="w-full max-w-lg rounded-xl bg-white shadow-xl" onClick={(event) => event.stopPropagation()}>
            <div className="border-b border-gray-100 px-5 py-4"><h3 className="font-semibold text-gray-900">Add department expense</h3></div>
            <div className="space-y-4 p-5">
              <label className="block text-sm font-medium text-gray-700">Category<select value={form.expense_category_id} onChange={(e) => setForm({ ...form, expense_category_id: e.target.value })} className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2"><option value="">Select category</option>{categories.filter((category) => category.active).map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
              {isAdmin && <label className="block text-sm font-medium text-gray-700">Department<select value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2">{departments.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>}
              <div className="grid grid-cols-2 gap-3">
                <label className="block text-sm font-medium text-gray-700">Date<input type="date" value={form.expense_date} onChange={(e) => setForm({ ...form, expense_date: e.target.value })} className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2" /></label>
                <label className="block text-sm font-medium text-gray-700">Amount (<CurrencyCode />)<input type="number" min="0.01" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2" /></label>
              </div>
              <label className="block text-sm font-medium text-gray-700">Receipt / reference<input value={form.receipt_reference} onChange={(e) => setForm({ ...form, receipt_reference: e.target.value })} className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2" /></label>
              <label className="block text-sm font-medium text-gray-700">Description (optional)<textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2" rows={3} /></label>
              {formError && <p className="text-sm text-red-600">{formError}</p>}
            </div>
            <div className="flex justify-end gap-3 border-t border-gray-100 px-5 py-4">
              <button onClick={() => setShowForm(false)} className="rounded-lg border border-gray-200 px-4 py-2 text-sm text-gray-600">Cancel</button>
              <button onClick={submitExpense} disabled={saving} className="flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">{saving && <Loader2 size={15} className="animate-spin" />}Save expense</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
