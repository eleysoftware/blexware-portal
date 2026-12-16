import { z } from "zod";

/** Contact page form; checked in the browser and again on the server. */
export const contactSchema = z.object({
  name: z.string().trim().min(2, "Please enter your name").max(80),
  email: z.string().trim().email("Enter a valid email address").max(160),
  company: z.string().trim().max(120).optional(),
  message: z.string().trim().min(20, "Tell us a little more (20+ characters)").max(2000),
});
