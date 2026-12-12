import { ImportView } from "./import-view"

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <ImportView id={id} />
}
