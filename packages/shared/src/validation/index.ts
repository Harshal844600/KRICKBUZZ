import { z } from 'zod';
import { CHAT_MAX_LENGTH, PREDICTION_BUCKETS } from '../cricket-engine/constants.js';

export const signupSchema = z.object({
  email: z.string().trim().email('Please provide a valid email address').max(254),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password is too long'),
  name: z
    .string()
    .trim()
    .min(2, 'Name must be at least 2 characters')
    .max(60, 'Name must be at most 60 characters'),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Please provide a valid email address').max(254),
  password: z.string().min(1, 'Password is required').max(128),
});

export const refreshSessionSchema = z.object({
  refreshToken: z.string().min(10, 'Invalid refresh token'),
});

export const createPredictionSchema = z.object({
  innings: z.coerce.number().int().min(1).max(2),
  over: z.coerce.number().int().min(1).max(50),
  bucket: z.enum(PREDICTION_BUCKETS),
});

export const chatMessageSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, 'Message cannot be empty')
    .max(CHAT_MAX_LENGTH, `Message cannot exceed ${CHAT_MAX_LENGTH} characters`),
});

export const askQuestionSchema = z.object({
  question: z
    .string()
    .trim()
    .min(2, 'Please enter a question about the match')
    .max(300, 'Question must be under 300 characters'),
});

export const simulateActionSchema = z
  .object({
    action: z.enum(['start', 'stop', 'restart', 'step']).default('start'),
    intervalMs: z.coerce.number().int().min(500).max(30000).optional(),
  })
  .optional()
  .default({ action: 'start' });

export const updateProfileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Name must be at least 2 characters')
    .max(60, 'Name must be at most 60 characters')
    .optional(),
  avatarUrl: z
    .string()
    .trim()
    .url('Avatar URL must be a valid URL')
    .refine((val) => val.startsWith('https://') || val.startsWith('http://'), {
      message: 'Avatar URL must use HTTP or HTTPS',
    })
    .nullable()
    .optional(),
});

export const ballsQuerySchema = z.object({
  since: z.coerce.number().int().min(0).default(0),
  limit: z.coerce.number().int().min(1).max(500).default(200),
  cycle: z.coerce.number().int().min(1).optional(),
});

export const leaderboardQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  cycle: z.coerce.number().int().min(1).optional(),
});
