import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function ModulePlaceholderPage() {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold tracking-tight"></h1>
        <Badge variant="secondary"></Badge>
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Domain Module Ready for Backend Wiring</CardTitle>
          <CardDescription></CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          This route is integrated into the MediStock Pharmacy shell and protected by your active Organization & Branch context.
        </CardContent>
      </Card>
    </div>
  );
}
