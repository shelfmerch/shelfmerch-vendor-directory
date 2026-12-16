import type { InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from 'react'

type ShellProps = {
  id: string
  label: string
  required?: boolean
  error?: string | null
  floated?: boolean
  invalid?: boolean
  multiline?: boolean
  className?: string
  children: ReactNode
}

export function FloatingField({
  id,
  label,
  required,
  error,
  floated,
  invalid,
  multiline,
  className,
  children,
}: ShellProps) {
  return (
    <div className={className}>
      <div
        className="float-field"
        data-floated={floated ? '' : undefined}
        data-invalid={invalid || error ? '' : undefined}
        data-multiline={multiline ? '' : undefined}
      >
        <label className="float-label" id={`${id}-label`} htmlFor={id}>
          {label}
          {required ? <span className="float-required"> *</span> : null}
        </label>
        {children}
      </div>
      {error ? (
        <p role="alert" className="float-error">
          {error}
        </p>
      ) : null}
    </div>
  )
}

type InputProps = {
  id: string
  label: string
  required?: boolean
  error?: string | null
  className?: string
  value: string
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'id' | 'value' | 'placeholder' | 'children'>

export function FloatingInput({ id, label, required, error, className, value, ...props }: InputProps) {
  return (
    <FloatingField
      id={id}
      label={label}
      required={required}
      error={error}
      floated={value.length > 0}
      className={className}
    >
      <input
        {...props}
        id={id}
        value={value}
        required={required}
        aria-invalid={error ? true : undefined}
        className="float-control"
      />
    </FloatingField>
  )
}

type AreaProps = {
  id: string
  label: string
  required?: boolean
  error?: string | null
  className?: string
  value: string
} & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'id' | 'value' | 'placeholder' | 'children'>

export function FloatingTextarea({ id, label, required, error, className, value, ...props }: AreaProps) {
  return (
    <FloatingField
      id={id}
      label={label}
      required={required}
      error={error}
      floated={value.length > 0}
      multiline
      className={className}
    >
      <textarea
        {...props}
        id={id}
        value={value}
        required={required}
        aria-invalid={error ? true : undefined}
        className="float-control"
      />
    </FloatingField>
  )
}
