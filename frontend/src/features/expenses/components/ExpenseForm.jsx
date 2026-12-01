import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { isFutureExpenseDate, minorToMajorInput, parseMajorAmount } from '../currencyAmount'
import '../employee-expenses.css'

const initialValues = { title: '', description: '', category: '', amount: '', currency: 'USD', expenseDate: '', merchant: '' }

export default function ExpenseForm({ mode, expense, categories = [], categoriesLoading = false, categoriesError, onRetryCategories, onSave, isSubmitting, apiError }) {
  const category = expense?.category
  const [values, setValues] = useState(() => expense ? {
    ...initialValues,
    title: expense.title ?? '', description: expense.description ?? '',
    category: typeof category === 'object' ? category?.id ?? '' : '',
    amount: (() => { try { return minorToMajorInput(expense.amountMinor, expense.currency) } catch { return '' } })(), currency: expense.currency ?? 'USD',
    expenseDate: expense.expenseDate?.slice(0, 10) ?? '', merchant: expense.merchant ?? '',
  } : initialValues)
  const [errors, setErrors] = useState({})

  function change(event) {
    const { name, value } = event.target
    setValues((current) => ({ ...current, [name]: value }))
    setErrors((current) => ({ ...current, [name]: undefined, form: undefined }))
  }

  function validate() {
    const next = {}
    if (!values.title.trim()) next.title = 'Enter an expense title.'
    if (values.title.trim().length > 120) next.title = 'Title must be 120 characters or fewer.'
    if (values.description.length > 2000) next.description = 'Description must be 2,000 characters or fewer.'
    if (!values.amount.trim()) next.amount = 'Enter an amount.'
    else {
      try { parseMajorAmount(values.amount, values.currency) }
      catch (error) { next.amount = error.message }
    }
    if (!values.currency.trim()) next.currency = 'Enter a currency code.'
    if (!values.expenseDate) next.expenseDate = 'Choose the expense date.'
    else if (isFutureExpenseDate(values.expenseDate)) next.expenseDate = 'Expense date cannot be in the future.'
    if (values.merchant.length > 120) next.merchant = 'Merchant must be 120 characters or fewer.'
    if (mode === 'create' && !values.category) next.category = 'A category is required, but category selection is unavailable.'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  async function submit(event) {
    event.preventDefault()
    if (isSubmitting || !validate()) return
    try {
      const amountMinor = parseMajorAmount(values.amount, values.currency)
      await onSave({
        title: values.title.trim(),
        ...(values.description.trim() ? { description: values.description.trim() } : {}),
        amountMinor,
        currency: values.currency.trim().toUpperCase(),
        expenseDate: values.expenseDate,
        ...(values.merchant.trim() ? { merchant: values.merchant.trim() } : {}),
        ...(mode === 'create' ? { category: values.category } : {}),
      })
    } catch (error) {
      setErrors((current) => ({ ...current, form: error?.message || 'The expense could not be saved.' }))
    }
  }

  const fieldError = (name) => errors[name] ? <span id={`${name}-error`} className="expense-field-error">{errors[name]}</span> : null

  return (
    <form className="expense-form" onSubmit={submit} noValidate aria-describedby="expense-form-intro">
      <p id="expense-form-intro" className="expense-form__intro">Fields marked required must be completed before saving.</p>
      {(errors.form || apiError) && <p className="expense-page-error__message" role="alert">{errors.form || apiError}</p>}
      <div className="expense-form__field">
        <label htmlFor="expense-title">Title <span aria-hidden="true">*</span></label>
        <input id="expense-title" name="title" value={values.title} maxLength={120} onChange={change} required aria-invalid={Boolean(errors.title)} aria-describedby={errors.title ? 'title-error' : undefined} />
        {fieldError('title')}
      </div>
      <div className="expense-form__field">
        <label htmlFor="expense-description">Description</label>
        <textarea id="expense-description" name="description" value={values.description} maxLength={2000} rows={4} onChange={change} aria-invalid={Boolean(errors.description)} aria-describedby={errors.description ? 'description-error' : undefined} />
        {fieldError('description')}
      </div>
      <div className="expense-form__field">
        <label htmlFor="expense-category">Category <span aria-hidden="true">*</span></label>
        {mode === 'create' ? (
          <select id="expense-category" name="category" value={values.category} disabled={categoriesLoading || Boolean(categoriesError) || categories.length === 0} onChange={change} aria-invalid={Boolean(errors.category)} aria-describedby={errors.category ? 'category-help category-error' : 'category-help'}>
            <option value="">{categoriesLoading ? 'Loading categories…' : categoriesError ? 'Categories unavailable' : categories.length ? 'Choose a category' : 'No active categories'}</option>
            {categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        ) : (
          <input id="expense-category" value={typeof category === 'object' ? category?.name ?? 'Category not returned' : 'Category not returned'} readOnly aria-readonly="true" />
        )}
        <span id="category-help" className="expense-field-help">{mode === 'create' ? 'Choose one active expense category.' : 'Category changes are unavailable from this form.'}</span>
        {categoriesError && mode === 'create' && <span className="expense-field-error" role="alert">{categoriesError.message} <button type="button" className="expense-form__retry" onClick={onRetryCategories}>Try again</button></span>}
        {!categoriesLoading && !categoriesError && categories.length === 0 && mode === 'create' && <span className="expense-field-help">No active categories are available. Contact your administrator.</span>}
        {fieldError('category')}
      </div>
      <div className="expense-form__row">
        <div className="expense-form__field">
          <label htmlFor="expense-amount">Amount <span aria-hidden="true">*</span></label>
          <input id="expense-amount" name="amount" type="number" min="0" step="any" inputMode="decimal" value={values.amount} onChange={change} required aria-invalid={Boolean(errors.amount)} aria-describedby={errors.amount ? 'amount-error' : undefined} />
          {fieldError('amount')}
        </div>
        <div className="expense-form__field">
          <label htmlFor="expense-currency">Currency <span aria-hidden="true">*</span></label>
          <input id="expense-currency" name="currency" value={values.currency} maxLength={3} autoCapitalize="characters" onChange={change} required aria-invalid={Boolean(errors.currency)} aria-describedby={errors.currency ? 'currency-error' : undefined} />
          {fieldError('currency')}
        </div>
      </div>
      <div className="expense-form__row">
        <div className="expense-form__field">
          <label htmlFor="expense-date">Expense date <span aria-hidden="true">*</span></label>
          <input id="expense-date" name="expenseDate" type="date" max={new Date().toLocaleDateString('en-CA')} value={values.expenseDate} onChange={change} required aria-invalid={Boolean(errors.expenseDate)} aria-describedby={errors.expenseDate ? 'expenseDate-error' : undefined} />
          {fieldError('expenseDate')}
        </div>
        <div className="expense-form__field">
          <label htmlFor="expense-merchant">Merchant</label>
          <input id="expense-merchant" name="merchant" value={values.merchant} maxLength={120} onChange={change} aria-invalid={Boolean(errors.merchant)} aria-describedby={errors.merchant ? 'merchant-error' : undefined} />
          {fieldError('merchant')}
        </div>
      </div>
      <div className="expense-form__actions">
        <Button type="submit" disabled={isSubmitting || (mode === 'create' && (!values.category || categoriesLoading || Boolean(categoriesError) || categories.length === 0))}>
          {isSubmitting ? 'Saving…' : mode === 'create' ? 'Create expense' : 'Save draft'}
        </Button>
      </div>
    </form>
  )
}
