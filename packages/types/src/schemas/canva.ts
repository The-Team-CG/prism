
export interface PrismCanvaConnection {
  configured: boolean;
  connected: boolean;
  connectedAt: string | null;
  templates: { proposal: boolean; testimonial: boolean };
}

export interface PrismCanvaDesign {
  designId: string;
  editUrl: string;
  viewUrl: string;
}
