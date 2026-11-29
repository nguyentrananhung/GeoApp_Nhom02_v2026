window.geoApp = {
    async exportPlot(svg) {
        const source = new Blob([new XMLSerializer().serializeToString(svg)], {
            type: "image/svg+xml;charset=utf-8"
        });
        const sourceUrl = URL.createObjectURL(source);
        try {
            const image = new Image();
            image.src = sourceUrl;
            await image.decode();

            const canvas = document.createElement("canvas");
            canvas.width = 1760;
            canvas.height = 1040;
            canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
            const png = await new Promise(resolve => canvas.toBlob(resolve));
            if (!png) throw new Error("Không tạo được ảnh PNG.");
            this.download(png, "canvas.png");
        } finally {
            URL.revokeObjectURL(sourceUrl);
        }
    },

    exportText(content, mimeType, filename) {
        this.download(new Blob([content], { type: mimeType }), filename);
    },

    download(blob, filename) {
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = filename;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
};
