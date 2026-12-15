import React, { useState } from 'react';
import styles from './RegistrationForm.module.css';

export interface FormField {
  label: string;
  type: 'text' | 'email' | 'phone' | 'textarea' | 'select' | 'checkbox' | 'number';
  required: boolean;
  options?: string[];
}

interface RegistrationFormProps {
  fields: FormField[];
  onSubmit: (responses: Record<string, any>) => Promise<void>;
  loading: boolean;
  error: string;
  initialValues?: Record<string, any>;
  buttonText?: string;
  onCancel?: () => void;
}

const normalizeOptions = (options: unknown): string[] => {
  if (Array.isArray(options)) {
    return options
      .map((option) => (typeof option === 'string' ? option.trim() : String(option ?? '').trim()))
      .filter(Boolean);
  }
  if (typeof options === 'string') {
    return options.split(',').map((option) => option.trim()).filter(Boolean);
  }
  return [];
};

const COMPACT_FIELD_TYPES = new Set<FormField['type']>(['text', 'email', 'phone', 'number']);

export const RegistrationForm = ({ fields, onSubmit, loading, error, initialValues = {}, buttonText = "Submit", onCancel }: RegistrationFormProps) => {
  const [values, setValues] = useState<Record<string, any>>(initialValues);
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});

  const handleChange = (label: string, value: any) => {
    setValues(prev => ({ ...prev, [label]: value }));
    if (validationErrors[label]) {
      setValidationErrors(prev => {
        const newErrors = { ...prev };
        delete newErrors[label];
        return newErrors;
      });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Validate
    const errors: Record<string, string> = {};
    fields.forEach(field => {
      if (field.required) {
        const val = values[field.label];
        if (val === undefined || val === null || val === '' || (field.type === 'checkbox' && !val)) {
          errors[field.label] = 'This field is required';
        }
      }
    });

    if (Object.keys(errors).length > 0) {
      setValidationErrors(errors);
      return;
    }

    await onSubmit(values);
  };

  return (
    <form className={styles.formContainer} onSubmit={handleSubmit} noValidate>
      {error && (
        <p className={styles.submitError} role="alert">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
          <span>{error}</span>
        </p>
      )}

      <div className={styles.fieldsGrid}>
        {fields.map((field, index) => {
          const fieldId = `registration-field-${index}`;
          const hasError = Boolean(validationErrors[field.label]);
          const isCompact =
            COMPACT_FIELD_TYPES.has(field.type) &&
            field.label.trim().length <= 10 &&
            !field.label.includes('?');
          const inputClass = `${styles.input} ${hasError ? styles.inputError : ''}`;

          return (
            <div
              key={`${field.label}-${index}`}
              className={`${styles.fieldGroup} ${isCompact ? styles.fieldCompact : ''}`}
            >
              <label className={styles.label} htmlFor={fieldId}>
                <span>{field.label}</span>
                {field.required && <span className={styles.asterisk} aria-hidden="true">*</span>}
              </label>

              {field.type === 'textarea' ? (
                <textarea
                  id={fieldId}
                  className={`${inputClass} ${styles.textarea}`}
                  value={values[field.label] || ''}
                  onChange={(e) => handleChange(field.label, e.target.value)}
                  aria-invalid={hasError || undefined}
                />
              ) : field.type === 'select' ? (
                <select
                  id={fieldId}
                  className={`${inputClass} ${styles.select}`}
                  value={values[field.label] || ''}
                  onChange={(e) => handleChange(field.label, e.target.value)}
                  aria-invalid={hasError || undefined}
                >
                  <option value="">Select an option</option>
                  {normalizeOptions(field.options).map((opt, i) => (
                    <option key={i} value={opt}>{opt}</option>
                  ))}
                </select>
              ) : field.type === 'checkbox' ? (
                <input
                  id={fieldId}
                  type="checkbox"
                  className={styles.checkbox}
                  checked={!!values[field.label]}
                  onChange={(e) => handleChange(field.label, e.target.checked)}
                  aria-invalid={hasError || undefined}
                />
              ) : (
                <input
                  id={fieldId}
                  type={field.type === 'phone' ? 'tel' : field.type}
                  className={inputClass}
                  value={values[field.label] || ''}
                  onChange={(e) => handleChange(field.label, e.target.value)}
                  aria-invalid={hasError || undefined}
                />
              )}

              {hasError && (
                <p className={styles.errorText} role="alert">{validationErrors[field.label]}</p>
              )}
            </div>
          );
        })}
      </div>

      <div className={styles.buttonGroup}>
        {onCancel && (
          <button
            type="button"
            className={styles.cancelButton}
            onClick={onCancel}
            disabled={loading}
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          className={styles.submitButton}
          disabled={loading}
        >
          {loading ? (
            <>
              <span className={styles.spinner} aria-hidden="true" />
              Processing…
            </>
          ) : (
            <>
              {buttonText}
              <svg className={styles.buttonArrow} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </>
          )}
        </button>
      </div>
    </form>
  );
};
