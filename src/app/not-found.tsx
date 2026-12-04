import { tr } from "@/i18n";
export default function NotFound() {
  return (
    <div className="py-16 text-center">
      <h1 className="text-2xl font-bold">{tr("页面不存在")}</h1>
      <p className="muted mt-2">{tr("您访问的页面不存在，或者您没有查看它的权限。")}</p>
      <p className="mt-4"><a href="/">{tr("返回首页")}</a></p>
    </div>
  );
}
