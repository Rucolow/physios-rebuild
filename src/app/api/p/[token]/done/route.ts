import { saveField } from '@/lib/fieldSave'

export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  return saveField(req, (await params).token, 'done')
}
