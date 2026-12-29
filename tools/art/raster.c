#include <math.h>
#include <stdlib.h>
// z-buffered barycentric rasteriser. v: xyz per vert (pixel space, z smaller = nearer), w: 1/w or NULL (perspective)
void raster(const double*v,const double*iw,const int*t,int nt,int W,int H,int*id,float*b,double*zb){
  for(int k=0;k<nt;k++){
    const double*A=v+3*t[3*k],*B=v+3*t[3*k+1],*C=v+3*t[3*k+2];
    double ar=(B[0]-A[0])*(C[1]-A[1])-(B[1]-A[1])*(C[0]-A[0]); if(fabs(ar)<1e-14) continue;
    double x0=fmin(A[0],fmin(B[0],C[0])),x1=fmax(A[0],fmax(B[0],C[0])),y0=fmin(A[1],fmin(B[1],C[1])),y1=fmax(A[1],fmax(B[1],C[1]));
    int ix0=(int)ceil(x0-.5),ix1=(int)floor(x1-.5),iy0=(int)ceil(y0-.5),iy1=(int)floor(y1-.5);
    if(ix0<0)ix0=0; if(iy0<0)iy0=0; if(ix1>W-1)ix1=W-1; if(iy1>H-1)iy1=H-1;
    for(int y=iy0;y<=iy1;y++)for(int x=ix0;x<=ix1;x++){
      double px=x+.5,py=y+.5;
      double w0=((B[0]-px)*(C[1]-py)-(B[1]-py)*(C[0]-px))/ar,w1=((C[0]-px)*(A[1]-py)-(C[1]-py)*(A[0]-px))/ar,w2=1-w0-w1;
      if(w0<-1e-9||w1<-1e-9||w2<-1e-9) continue;
      double z=w0*A[2]+w1*B[2]+w2*C[2]; long p=(long)y*W+x;
      if(z<zb[p]){ zb[p]=z; id[p]=k;
        if(iw){ double a=w0*iw[t[3*k]],c=w1*iw[t[3*k+1]],d=w2*iw[t[3*k+2]],s=a+c+d; b[3*p]=a/s;b[3*p+1]=c/s;b[3*p+2]=d/s; }
        else { b[3*p]=w0;b[3*p+1]=w1;b[3*p+2]=w2; } } } } }
// vertex AO: hemisphere ray sampling against height-field depth maps is done in python; this is BVH-free capsule/tri helper: none
