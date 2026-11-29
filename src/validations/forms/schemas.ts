import { z } from 'zod';
import { UI } from '@/constants';

const minLengthMessage = (min: number): string =>
  UI.validation.minLength.replace('{min}', String(min));

export const loginSchema = z.object({
  username: z.string().trim().min(1, UI.validation.required),
  password: z.string().min(1, UI.validation.required),
});

export type LoginFormValues = z.infer<typeof loginSchema>;

export const forgotPasswordSchema = z.object({
  identifier: z.string().trim().min(1, UI.validation.required),
});

export type ForgotPasswordFormValues = z.infer<typeof forgotPasswordSchema>;

export const primarySetupSchema = z
  .object({
    username: z.string().trim().min(3, minLengthMessage(3)),
    fullName: z.string().trim().min(2, minLengthMessage(2)),
    password: z.string().min(8, minLengthMessage(8)),
    confirmPassword: z.string().min(8, minLengthMessage(8)),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: UI.auth.setupPasswordMismatch,
    path: ['confirmPassword'],
  });

export type PrimarySetupFormValues = z.infer<typeof primarySetupSchema>;

export const primaryPasswordOnlySchema = z
  .object({
    password: z.string().min(8, minLengthMessage(8)),
    confirmPassword: z.string().min(8, minLengthMessage(8)),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: UI.auth.setupPasswordMismatch,
    path: ['confirmPassword'],
  });

export type PrimaryPasswordOnlyFormValues = z.infer<
  typeof primaryPasswordOnlySchema
>;

export const evidenceUploadSchema = z.object({
  targetDate: z.string().min(1, UI.validation.required),
  type: z.enum(['medical', 'leaveLetter', 'activity', 'other']),
  reason: z.string().trim().min(3, minLengthMessage(3)),
  notifyEmail: z
    .string()
    .trim()
    .email(UI.validation.invalidEmail)
    .or(z.literal(''))
    .optional(),
});

export type EvidenceUploadFormValues = z.infer<typeof evidenceUploadSchema>;

export const userFormSchema = z.object({
  username: z.string().trim().min(3, minLengthMessage(3)),
  password: z.string().min(6, minLengthMessage(6)),
  fullName: z.string().trim().min(2, minLengthMessage(2)),
  email: z
    .string()
    .trim()
    .email(UI.validation.invalidEmail)
    .or(z.literal(''))
    .optional(),
  role: z.enum(['teacher', 'student', 'admin']),
  classroomId: z.string().optional(),
  studentId: z.string().optional(),
});

export type UserFormValues = z.infer<typeof userFormSchema>;

export const userEditFormSchema = userFormSchema.extend({
  password: z
    .string()
    .refine((val) => val.length === 0 || val.length >= 6, {
      message: minLengthMessage(6),
    }),
});

export const classroomFormSchema = z.object({
  name: z.string().trim().min(1, UI.validation.required),
  gradeLevel: z.string().trim().min(1, UI.validation.required),
  advisorName: z.string().trim().min(2, minLengthMessage(2)),
});

export type ClassroomFormValues = z.infer<typeof classroomFormSchema>;

export const studentFormSchema = z.object({
  studentCode: z.string().trim().min(3, minLengthMessage(3)),
  fullName: z.string().trim().min(2, minLengthMessage(2)),
  classroomId: z.string().min(1, UI.validation.required),
});

export type StudentFormValues = z.infer<typeof studentFormSchema>;

export const settingsFormSchema = z.object({
  systemOwner: z.string().trim().min(1, UI.validation.required),
  schoolName: z.string().trim().min(1, UI.validation.required),
  academicYear: z.string().trim().min(4, minLengthMessage(4)),
  semester: z.string().trim().min(1, UI.validation.required),
  normalCheckInTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, UI.validation.invalidTimeFormat),
  lateThresholdMinutes: z.coerce.number().int().positive(UI.validation.positiveNumber),
  maxEvidenceSizeMb: z.coerce.number().positive(UI.validation.positiveNumber),
  allowedEvidenceTypes: z
    .array(z.string())
    .min(1, UI.validation.selectAtLeastOneFileType),
  allowRetroactiveEvidence: z.boolean(),
  singleUserFullAccess: z.boolean().optional(),
});

export type SettingsFormValues = z.infer<typeof settingsFormSchema>;
