import { tr } from "@/i18n";
export default function NotFound() {
  return (
    <div className="py-16 text-center">
      <h1 className="text-2xl font-bold">{tr("site.page_not_found")}</h1>
      <p className="muted mt-2">{tr("site.this_page_does_not_exist_or_you")}</p>
      <p className="mt-4"><a href="/">{tr("site.back_to_the_home_page")}</a></p>
    </div>
  );
}
