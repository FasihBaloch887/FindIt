// Makes a chosen photo small enough to upload (longest side 640 px, JPG).
export async function compressPhoto(file) {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type))
        throw new Error('Select a JPG, PNG or WebP image.');
    if (file.size > 15 * 1024 * 1024)
        throw new Error('Select an image smaller than 15 MB.');
    const url = URL.createObjectURL(file);
    try {
        const image = new Image();
        image.src = url;
        await image.decode();
        const scale = Math.min(1, 640 / Math.max(image.width, image.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        const context = canvas.getContext('2d');
        // White background, otherwise transparent PNG areas turn black.
        context.fillStyle = '#fff';
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        // Lower the quality until the photo is below the server limit.
        for (const quality of [.7, .55, .4]) {
            const data = canvas.toDataURL('image/jpeg', quality);
            if (data.length < 155000)
                return data;
        }
        throw new Error('This photo is too detailed. Please choose another one.');
    }
    finally {
        URL.revokeObjectURL(url);
    }
}
