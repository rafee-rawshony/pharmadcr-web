import { redirect } from 'next/navigation';

// Redirect legacy tour-plans route to the updated Call Plan page
export default function LegacyTourPlansRedirect() {
  redirect('/dashboard/call-plans');
}
