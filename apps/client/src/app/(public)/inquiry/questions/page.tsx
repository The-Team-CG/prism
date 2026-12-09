import { InquiryQuestionsView } from "@/features/inquiry/questions/views/inquiry-questions-view";

export default async function InquiryQuestionsPage({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const { token } = await searchParams;
  return <InquiryQuestionsView token={Array.isArray(token) ? token[0] ?? "" : token ?? ""} />;
}
