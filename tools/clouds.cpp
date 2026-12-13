// Offline cumulus volume for the skydome. RG store coverage and integrated sunlight.
// c++ -O3 -std=c++17 tools/clouds.cpp -o /tmp/clouds && /tmp/clouds > /tmp/clouds.ppm
// ffmpeg -i /tmp/clouds.ppm -q:v 2 -pix_fmt yuvj444p src/art/clouds.jpg
#include <algorithm>
#include <atomic>
#include <cmath>
#include <cstdio>
#include <random>
#include <thread>
#include <vector>

using namespace std;
constexpr int N=128, width=4096, height=1024;
constexpr float pi=3.14159265f;
static float field[N*N*N];
static unsigned char rgb[height][width][3];
inline float mixf(float a,float b,float f){return a+f*(b-a);}
inline float smoothf(float a){return a*a*(3-2*a);}
inline float sat(float a){return max(0.f,min(1.f,a));}
inline float tex(int a,int b,int c){return field[(a&127) | ((b&127)<<7) | ((c&127)<<14)];}
float noise(float x,float y,float z){
  int a=floor(x),b=floor(y),c=floor(z);
  x=smoothf(x-a);y=smoothf(y-b);z=smoothf(z-c);
  float x0=mixf(tex(a,b,c),tex(a+1,b,c),x), x1=mixf(tex(a,b+1,c),tex(a+1,b+1,c),x);
  float x2=mixf(tex(a,b,c+1),tex(a+1,b,c+1),x), x3=mixf(tex(a,b+1,c+1),tex(a+1,b+1,c+1),x);
  return mixf(mixf(x0,x1,y),mixf(x2,x3,y),z);
}
float clouds(float x,float y,float z,bool fine){
  x+=11.f;z+=55.f;
  float t=y-2.38f;
  float a=noise(x*.46f,1,z*.46f)*.87f+.17f-abs(t)*.81f-max(0.f,-t-.15f)*2.f;
  if(a<-.39f)return 0;
  a+=.43f*noise(1.13f*x,1.19f*y,z*1.13f);
  if(a<-.35f)return 0;
  a+=.2f*noise(2.89f*x,2.87f*y,z*2.89f)+.092f*noise(6.37f*x,y*6.37f,z*6.37f);
  if(a<-.12f)return 0;
  if(fine) a+=.052f*noise(x*14.6f,y*14.f,z*14.6f)+.032f*noise(x*31.f,y*31.f,z*31.f)+.015f*noise(x*73.f,y*79.f,z*73.f);
  return sat(3.2f*a);
}
atomic<int> row{0};
void render(int i){
  mt19937 gen(i+17);
  uniform_real_distribution<float> jitter(0.f,1.f);
  const float alt=(1-(i+.5f)/height)*pi*.5f, dy=sin(alt);
  for(int j=0;j<width;j++){
    const float ang=((j+.5f)/width-.5f)*pi*2,dx=sin(ang)*cos(alt),dz=-cos(ang)*cos(alt);
    float a=0,light=0;
    float dt=.045f+max(0.f,(.3f-dy)*.16f);
    float end=min(27.f,3.54f/dy);
    for(float d=1.85f/dy+jitter(gen)*dt; d<end && a<.996f; d+=dt){
      float x=d*dx,y=d*dy,z=d*dz;
      float f=clouds(x,y,z,true);
      if(f<.001f)continue;
      float trans=1;
      for(float s:{.065f,.17f,.3f,.50f,.78f,1.16f}){
        trans*=exp(-clouds(x-.67f*s,y+.64f*s,z+.38f*s,false)*(.44f+s*.4f));
      }
      float da=(1-a)*(1-exp(-dt*f*7.f));
      light+=da*(.1f+.24f*sat((y-2)/1.4f)+.66f*trans);
      a+=da;
    }
    a*=smoothf(sat((dy-.036f)/.14f));
    rgb[i][j][0]=(unsigned char)(sat(a)*255.f);
    rgb[i][j][1]=(unsigned char)(sat(light)*255.f);
    rgb[i][j][2]=rgb[i][j][1];
  }
}
int main(){
  mt19937 gen(1199);
  for(auto& e:field) e=uniform_real_distribution<float>(-1,1)(gen);
  vector<thread> threads;
  for(int i=0;i<6;i++)threads.emplace_back([]{ for(int r;(r=row++)<height;)render(r); });
  for(auto& thread:threads)thread.join();
  printf("P6\n%d %d\n255\n",width,height);
  fwrite(rgb,1,sizeof(rgb),stdout);
}
