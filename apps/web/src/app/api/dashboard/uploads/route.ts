import { handleApiError, requireApiMerchant } from '@/lib/auth';
import { imageStorage } from '@/lib/storage';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const { membership } = await requireApiMerchant();
    const formData = await request.formData();
    const file = formData.get('file');

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: 'VALIDATION_ERROR', message: 'Image file is required' },
        { status: 400 },
      );
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const result = await imageStorage.uploadImage({
      merchantId: membership.merchantId,
      fileName: file.name,
      contentType: file.type,
      bytes,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    if (err instanceof Error && err.message.includes('Image')) {
      return NextResponse.json({ error: 'VALIDATION_ERROR', message: err.message }, { status: 400 });
    }
    return handleApiError(err);
  }
}
